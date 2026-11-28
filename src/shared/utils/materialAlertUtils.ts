// Copied from PaintPro-Web src/utils/materialAlertUtils.ts (downloadCSV removed: browser-only).
import {
  Site,
  SiteMaterialItem,
  Attendance,
  SiteExpense,
  SiteMaterialAlert,
  MaterialCategory,
} from '@shared/types';

export interface MaterialAlertsSummary {
  alerts: SiteMaterialAlert[];
  totalSitesCount: number;
  alertedSitesCount: number; // >10% overrun
  warningSitesCount: number; // 0-10% overrun
  healthySitesCount: number; // <= 0% overrun
  totalEstimatedMaterialBudget: number;
  totalActualContractorMaterialCost: number;
  totalGrossMaterialCost: number;
  totalMaterialOverrunAmount: number;
  totalProfitLossFromMaterials: number;
  averageMarginErosionPct: number;
  highRiskSites: SiteMaterialAlert[];
}

/**
 * Calculates material budget adherence and profitability risk for a single site.
 */
export function calculateSiteMaterialAlert(
  site: Site,
  allMaterials: SiteMaterialItem[],
  allAttendance: Attendance[],
  allSiteExpenses: SiteExpense[]
): SiteMaterialAlert {
  const siteMaterials = allMaterials.filter(m => m.site_id === site.id);
  const siteAttendance = allAttendance.filter(a => a.site_id === site.id && !a.is_casual_work);
  const siteExpenses = allSiteExpenses.filter(e => e.site_id === site.id);

  // 1. Estimated Material Budget
  let estimatedMaterialBudget = 0;
  if (site.estimated_material_budget !== undefined && site.estimated_material_budget !== null && site.estimated_material_budget > 0) {
    estimatedMaterialBudget = Number(site.estimated_material_budget);
  } else if (site.site_type === 'Contract' && site.total_budget > 0) {
    // Standard industry benchmark for painting contractors: ~35% of total budget is material allocation
    estimatedMaterialBudget = Math.round(site.total_budget * 0.35);
  } else {
    estimatedMaterialBudget = 0;
  }

  // 2. Actual Material Costs
  let totalGrossMaterialCost = 0;
  let actualContractorMaterialCost = 0;
  let clientReimbursedCost = 0;
  let pendingClientReimbursements = 0;
  let clientSuppliedValue = 0;

  const categoryMap = new Map<MaterialCategory, { cost: number; itemsCount: number }>();

  for (const mat of siteMaterials) {
    const cost = Number(mat.total_cost || 0);
    totalGrossMaterialCost += cost;

    if (mat.billing_status === 'Contractor Expense') {
      actualContractorMaterialCost += cost;

      const cat = mat.category || 'Other';
      const existing = categoryMap.get(cat) || { cost: 0, itemsCount: 0 };
      categoryMap.set(cat, {
        cost: existing.cost + cost,
        itemsCount: existing.itemsCount + 1,
      });
    } else if (mat.billing_status === 'Client-Reimbursed Material') {
      clientReimbursedCost += cost;
      if (!mat.is_reimbursed) {
        pendingClientReimbursements += cost;
      }
    } else if (mat.billing_status === 'Client-Supplied Material') {
      clientSuppliedValue += cost;
    }
  }

  // Category Breakdown sorted descending by spend
  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, data]) => ({
      category,
      cost: data.cost,
      percentageOfTotal: actualContractorMaterialCost > 0
        ? Math.round((data.cost / actualContractorMaterialCost) * 100)
        : 0,
      itemsCount: data.itemsCount,
    }))
    .sort((a, b) => b.cost - a.cost);

  const topDriver = categoryBreakdown[0];

  // 3. Overrun Calculation
  const materialOverrunAmount = actualContractorMaterialCost - estimatedMaterialBudget;
  let overrunPercentage = 0;
  if (estimatedMaterialBudget > 0) {
    overrunPercentage = Number(((materialOverrunAmount / estimatedMaterialBudget) * 100).toFixed(1));
  } else if (actualContractorMaterialCost > 0) {
    overrunPercentage = 100;
  } else {
    overrunPercentage = 0;
  }

  // Labour-based sites usually have no material estimate (client supplies paint): with
  // nothing to compare against, contractor-paid material is a cost, not an "overrun".
  const isLabourBased = site.site_type === 'Labour-Based';
  if (isLabourBased && estimatedMaterialBudget <= 0) {
    overrunPercentage = 0;
  }

  const isOverBudget = estimatedMaterialBudget > 0 || !isLabourBased ? materialOverrunAmount > 0 : false;
  // Threshold: > 10%
  const isAlertTriggered = overrunPercentage > 10;
  const alertSeverity: 'critical' | 'warning' | 'normal' = isAlertTriggered
    ? 'critical'
    : isOverBudget
    ? 'warning'
    : 'normal';

  // 4. Profitability Impact Analysis
  const totalLabourCost = siteAttendance.reduce((sum, a) => sum + Number(a.wage_for_day || 0), 0);
  const totalPettyCashCost = siteExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const totalCostToDate = totalLabourCost + actualContractorMaterialCost + totalPettyCashCost;
  const totalContractBudget = isLabourBased ? 0 : Number(site.total_budget || 0);
  const totalShiftsWorked = siteAttendance.reduce((sum, a) => sum + Number(a.shift_count || 0), 0);

  // Contract sites earn the contract value; labour-based sites earn shifts × client rate.
  const revenueBasis = isLabourBased
    ? totalShiftsWorked * Number(site.client_rate_per_shift || 0)
    : totalContractBudget;
  const marginAssessable = revenueBasis > 0;

  const remainingContractBudget = revenueBasis - totalCostToDate;
  const currentRealizedProfit = remainingContractBudget;
  const currentRealizedMarginPct = marginAssessable
    ? Math.round((currentRealizedProfit / revenueBasis) * 100)
    : 0;

  // Baseline projected with expected materials
  const originalExpectedCost = totalLabourCost + estimatedMaterialBudget + totalPettyCashCost;
  const originalProjectedProfit = revenueBasis - originalExpectedCost;
  const originalProjectedMarginPct = marginAssessable
    ? Math.round((originalProjectedProfit / revenueBasis) * 100)
    : 0;

  const marginErosionPct = Math.max(0, originalProjectedMarginPct - currentRealizedMarginPct);
  const potentialProfitLoss = Math.max(0, materialOverrunAmount);

  let profitRiskLevel: 'Critical Risk' | 'Moderate Risk' | 'Healthy' = 'Healthy';
  if (!marginAssessable) {
    // Nothing to measure against yet (contract value / client rate not set, or no shifts
    // billed). Not a loss: flag for attention only if money is already being spent.
    profitRiskLevel = totalCostToDate > 0 && !isLabourBased ? 'Moderate Risk' : 'Healthy';
    if (isLabourBased && totalCostToDate > 0 && !Number(site.client_rate_per_shift || 0)) {
      profitRiskLevel = 'Moderate Risk';
    }
  } else if (isLabourBased) {
    // Per-shift labour supply: 10-20% over wages is a normal margin. Only a loss is critical.
    if (remainingContractBudget < 0) profitRiskLevel = 'Critical Risk';
    else if (isOverBudget || currentRealizedMarginPct < 10) profitRiskLevel = 'Moderate Risk';
  } else if (isAlertTriggered || currentRealizedMarginPct < 10 || remainingContractBudget < 0) {
    profitRiskLevel = 'Critical Risk';
  } else if (isOverBudget || currentRealizedMarginPct < 20) {
    profitRiskLevel = 'Moderate Risk';
  }

  // 5. Automated Root Causes & Recommendations
  const rootCauses: string[] = [];
  const recommendedActions: string[] = [];

  if (isAlertTriggered) {
    if (topDriver) {
      rootCauses.push(
        `High expenditure in ${topDriver.category} (₹${topDriver.cost.toLocaleString('en-IN')}, ${topDriver.percentageOfTotal}% of material spend) exceeds estimated allocation.`
      );
    }
    if (marginErosionPct >= 5) {
      rootCauses.push(
        `Material cost overrun of ₹${materialOverrunAmount.toLocaleString('en-IN')} (+${overrunPercentage}%) has compressed profit margin by ${marginErosionPct}% (from ${originalProjectedMarginPct}% to ${currentRealizedMarginPct}%).`
      );
    }
    if (!isLabourBased && site.status === 'Ongoing' && remainingContractBudget < totalContractBudget * 0.15) {
      rootCauses.push(
        `Remaining contract budget cushion is depleted to only ₹${remainingContractBudget.toLocaleString('en-IN')}. Further material draws risk overall job loss.`
      );
    }

    // Recommendations
    recommendedActions.push(
      'Issue a formal Client Variation Order / Extra Scope Invoice if surface leveling or premium shade coats were added.'
    );
    if (pendingClientReimbursements > 0) {
      recommendedActions.push(
        `Submit pending reimbursable bills (₹${pendingClientReimbursements.toLocaleString('en-IN')}) to the client immediately for settlement.`
      );
    }
    recommendedActions.push(
      'Perform an on-site physical stock audit to verify paint can seal integrity and prevent application wastage.'
    );
    recommendedActions.push(
      'Review remaining stage trade shift plans and negotiate bulk volume contractor discount with paint dealer.'
    );
  } else if (isOverBudget) {
    rootCauses.push(
      `Material costs slightly exceed budget by ₹${materialOverrunAmount.toLocaleString('en-IN')} (+${overrunPercentage}%). Approaching alert threshold.`
    );
    recommendedActions.push('Monitor material dispatch rate for subsequent stage coats.');
  } else if (!marginAssessable && totalCostToDate > 0) {
    rootCauses.push(
      isLabourBased
        ? 'Client rate per shift is not set, so billing and margin cannot be calculated.'
        : 'Contract value is not set, so the margin cannot be calculated.'
    );
    recommendedActions.push(isLabourBased ? 'Edit the site and add the client rate per shift.' : 'Edit the site and add the contract value.');
  } else if (isLabourBased) {
    rootCauses.push('Labour-based site: billed per shift. Margin = shifts × client rate − (wages + materials + expenses).');
    recommendedActions.push('Keep the client rate above the painters\' daily wages to protect the margin.');
  } else {
    rootCauses.push('Material consumption is strictly within allocated estimates.');
    recommendedActions.push('Maintain current paint spread rate and inventory security.');
  }

  return {
    site,
    siteId: site.id,
    siteName: site.site_name,
    clientName: site.client_name,
    siteStatus: site.status,
    siteType: site.site_type || 'Contract',
    totalContractBudget,
    revenueBasis,
    marginAssessable,
    totalShiftsWorked,

    estimatedMaterialBudget,
    actualContractorMaterialCost,
    totalGrossMaterialCost,
    clientReimbursedCost,
    clientSuppliedValue,
    materialOverrunAmount,
    overrunPercentage,
    isOverBudget,
    isAlertTriggered,
    alertSeverity,

    totalLabourCost,
    totalPettyCashCost,
    totalCostToDate,
    remainingContractBudget,
    originalProjectedProfit,
    originalProjectedMarginPct,
    currentRealizedProfit,
    currentRealizedMarginPct,
    marginErosionPct,
    potentialProfitLoss,
    profitRiskLevel,

    categoryBreakdown,
    topDriverCategory: topDriver?.category,
    topDriverCost: topDriver?.cost,
    materialItemsCount: siteMaterials.length,
    pendingClientReimbursements,

    rootCauses,
    recommendedActions,
  };
}

/**
 * Aggregates all site material alerts across the organization.
 */
export function calculateAllSitesMaterialAlerts(
  sites: Site[],
  allMaterials: SiteMaterialItem[],
  allAttendance: Attendance[],
  allSiteExpenses: SiteExpense[]
): MaterialAlertsSummary {
  const alerts = sites.map(site =>
    calculateSiteMaterialAlert(site, allMaterials, allAttendance, allSiteExpenses)
  );

  const alertedSitesCount = alerts.filter(a => a.isAlertTriggered).length;
  const warningSitesCount = alerts.filter(a => a.isOverBudget && !a.isAlertTriggered).length;
  const healthySitesCount = alerts.filter(a => !a.isOverBudget).length;

  const totalEstimatedMaterialBudget = alerts.reduce((sum, a) => sum + a.estimatedMaterialBudget, 0);
  const totalActualContractorMaterialCost = alerts.reduce((sum, a) => sum + a.actualContractorMaterialCost, 0);
  const totalGrossMaterialCost = alerts.reduce((sum, a) => sum + a.totalGrossMaterialCost, 0);
  const totalMaterialOverrunAmount = alerts.reduce(
    (sum, a) => sum + (a.materialOverrunAmount > 0 ? a.materialOverrunAmount : 0),
    0
  );
  const totalProfitLossFromMaterials = alerts.reduce((sum, a) => sum + a.potentialProfitLoss, 0);

  const totalErosion = alerts.reduce((sum, a) => sum + a.marginErosionPct, 0);
  const averageMarginErosionPct = alerts.length > 0 ? Number((totalErosion / alerts.length).toFixed(1)) : 0;

  const highRiskSites = alerts.filter(a => a.isAlertTriggered);

  return {
    alerts,
    totalSitesCount: sites.length,
    alertedSitesCount,
    warningSitesCount,
    healthySitesCount,
    totalEstimatedMaterialBudget,
    totalActualContractorMaterialCost,
    totalGrossMaterialCost,
    totalMaterialOverrunAmount,
    totalProfitLossFromMaterials,
    averageMarginErosionPct,
    highRiskSites,
  };
}

/**
 * Escapes a single cell value for CSV output in accordance with RFC 4180.
 */
function escapeCsv(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '""';
  const str = String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return `"${str}"`;
}

/**
 * Generates an audit-ready CSV report for Material Budget Overruns and Profitability Risk.
 */
export function generateMaterialAlertsCSV(
  alerts: SiteMaterialAlert[],
  companyName: string = 'PaintPro Contracting Solutions',
  orgCode: string = 'PAINTPRO'
): string {
  const generatedAt = new Date().toISOString();
  const lines: string[] = [];

  // Header metadata
  lines.push(`${escapeCsv(companyName)} - Material Budget Overrun & Profitability Risk Ledger`);
  lines.push(`Organization Code: ${escapeCsv(orgCode)},Generated At: ${escapeCsv(generatedAt)},Alert Threshold: >10% Overrun`);
  lines.push('');

  // Column Headers
  const headers = [
    'Site Name',
    'Client Name',
    'Site Type',
    'Status',
    'Contract Budget (INR)',
    'Est. Material Budget (INR)',
    'Actual Material Cost (INR)',
    'Variance Amount (INR)',
    'Overrun (%)',
    'Alert Status (>10%)',
    'Labour Spent (INR)',
    'Petty Cash (INR)',
    'Total Cost to Date (INR)',
    'Remaining Budget (INR)',
    'Original Margin (%)',
    'Realized Margin (%)',
    'Margin Erosion (%)',
    'Top Cost Driver Category',
    'Profit Risk Level',
  ];
  lines.push(headers.map(h => escapeCsv(h)).join(','));

  // Rows
  for (const a of alerts) {
    const row = [
      a.siteName,
      a.clientName,
      a.siteType,
      a.siteStatus,
      a.totalContractBudget,
      a.estimatedMaterialBudget,
      a.actualContractorMaterialCost,
      a.materialOverrunAmount,
      `${a.overrunPercentage}%`,
      a.isAlertTriggered ? 'TRIGGERED (>10%)' : a.isOverBudget ? 'CAUTION (0-10%)' : 'HEALTHY',
      a.totalLabourCost,
      a.totalPettyCashCost,
      a.totalCostToDate,
      a.remainingContractBudget,
      `${a.originalProjectedMarginPct}%`,
      `${a.currentRealizedMarginPct}%`,
      `-${a.marginErosionPct}%`,
      a.topDriverCategory || 'N/A',
      a.profitRiskLevel,
    ];
    lines.push(row.map(r => escapeCsv(r)).join(','));
  }

  // Summary row
  const totalBudget = alerts.reduce((s, a) => s + a.totalContractBudget, 0);
  const totalEstMat = alerts.reduce((s, a) => s + a.estimatedMaterialBudget, 0);
  const totalActMat = alerts.reduce((s, a) => s + a.actualContractorMaterialCost, 0);
  const totalOverrun = alerts.reduce((s, a) => s + (a.materialOverrunAmount > 0 ? a.materialOverrunAmount : 0), 0);
  const totalLabour = alerts.reduce((s, a) => s + a.totalLabourCost, 0);
  const totalPetty = alerts.reduce((s, a) => s + a.totalPettyCashCost, 0);
  const totalCost = alerts.reduce((s, a) => s + a.totalCostToDate, 0);
  const totalRemaining = alerts.reduce((s, a) => s + a.remainingContractBudget, 0);

  lines.push('');
  const summaryRow = [
    'TOTALS / PORTFOLIO SUMMARY',
    `${alerts.length} Sites (${alerts.filter(a => a.isAlertTriggered).length} Alerted)`,
    '',
    '',
    totalBudget,
    totalEstMat,
    totalActMat,
    totalOverrun,
    totalEstMat > 0 ? `${(((totalActMat - totalEstMat) / totalEstMat) * 100).toFixed(1)}%` : '0%',
    `${alerts.filter(a => a.isAlertTriggered).length} Critical Overruns`,
    totalLabour,
    totalPetty,
    totalCost,
    totalRemaining,
    '',
    '',
    '',
    '',
    '',
  ];
  lines.push(summaryRow.map(s => escapeCsv(s)).join(','));

  return '\uFEFF' + lines.join('\r\n');
}

/**
 * Downloads a CSV string to user browser.
 */
