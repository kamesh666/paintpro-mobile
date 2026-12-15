import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { useTheme } from '@/theme/ThemeProvider';
import { font, gradient, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { FilterChips } from '@/components/Controls';
import { Screen, ScreenHeader, Segmented } from '@/components/Chrome';
import { Card } from '@/components/Surfaces';
import { concrete, GRADES, steel, TILE_SIZES, tiles, type Grade, type TileSize } from '@/features/calculators/logic';

type Tool = 'steel' | 'tiles' | 'conc';
const DIAS = [8, 10, 12, 16, 20, 25, 28, 32];
const n2 = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** One number with − and + (Calculators artboard). */
function Stepper({ label, value, step, onChange, format = n2 }: {
  label: string; value: number; step: number; onChange: (v: number) => void; format?: (n: number) => string;
}) {
  const { colors } = useTheme();
  const set = (v: number) => onChange(Math.max(step, +v.toFixed(2)));
  return (
    <View style={[styles.field, { borderBottomColor: colors.line }]}>
      <AppText style={{ fontSize: 16, flex: 1 }}>{label}</AppText>
      <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: format(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => set(e.nativeEvent.actionName === 'increment' ? value + step : value - step)}>
        <Pressable accessibilityLabel={`Less ${label}`} onPress={() => set(value - step)} style={[styles.stepBtn, { backgroundColor: colors.wash2 }]}>
          <AppText style={{ fontSize: 20, lineHeight: 24 }}>−</AppText>
        </Pressable>
        <AppText numeric style={{ minWidth: 64, textAlign: 'center', fontSize: 18, fontFamily: font.bold }}>{format(value)}</AppText>
        <Pressable accessibilityLabel={`More ${label}`} onPress={() => set(value + step)} style={[styles.stepBtn, { backgroundColor: colors.wash2 }]}>
          <AppText style={{ fontSize: 20, lineHeight: 24 }}>+</AppText>
        </Pressable>
      </View>
    </View>
  );
}

/** Calculators — steel weight, floor tiles and concrete mix, as on the "Calculators" artboard. */
export default function CalculatorsScreen() {
  const { colors } = useTheme();
  const [tool, setTool] = useState<Tool>('steel');
  const [dia, setDia] = useState(12);
  const [bars, setBars] = useState(24);
  const [cut, setCut] = useState(3.2);
  const [size, setSize] = useState<TileSize>('s2');
  const [L, setL] = useState(14);
  const [W, setW] = useState(12);
  const [waste, setWaste] = useState(7);
  const [grade, setGrade] = useState<Grade>('M20');
  const [cl, setCl] = useState(6);
  const [cb, setCb] = useState(4.5);
  const [cd, setCd] = useState(0.13);

  let hero: { label: string; value: string; sub: string; bg: string };
  let outs: { k: string; v: string }[];
  if (tool === 'steel') {
    const r = steel({ dia, bars, length: cut });
    hero = { label: `${bars} bars × ${n2(cut)} m × ${dia}² ÷ 162`, value: `${n2(Math.round(r.kg * 10) / 10)} kg`, sub: `${r.kgPerM.toFixed(3)} kg per metre`, bg: gradient.amber };
    outs = [{ k: 'Total length', v: `${n2(r.totalLength)} m` }, { k: 'Labour at ₹9/kg', v: formatINR(Math.round(r.labour)) }, { k: 'Steel at ₹68/kg', v: formatINR(Math.round(r.material)) }];
  } else if (tool === 'tiles') {
    const r = tiles({ size, length: L, width: W, wastagePct: waste });
    const t = TILE_SIZES[size];
    hero = { label: `${L} × ${W} ft room · ${t.label}`, value: `${r.count} tiles`, sub: `${r.boxes} boxes of ${t.perBox} · ${waste}% wastage`, bg: gradient.green };
    outs = [{ k: 'Floor area', v: `${n2(r.area)} sqft` }, { k: 'Adhesive', v: `${r.adhesiveBags} bags` }, { k: 'Tiles at ₹48/sqft', v: formatINR(Math.round(r.cost)) }];
  } else {
    const r = concrete({ grade, length: cl, width: cb, depth: cd });
    hero = { label: `${n2(r.volume)} m³ of ${grade} concrete`, value: `${n2(Math.ceil(r.bags * 10) / 10)} bags`, sub: `of cement · mix ${r.mix}`, bg: gradient.slate };
    outs = [{ k: 'Sand', v: `${n2(r.sandCft)} cft` }, { k: 'Aggregate 20 mm', v: `${n2(r.aggregateCft)} cft` }, { k: 'Cement weight', v: `${n2(Math.round(r.cementKg))} kg` }];
  }

  return (
    <Screen contentGap={14}>
      <ScreenHeader back="More" title="Calculators" />
      <View style={{ paddingHorizontal: 16 }}>
        <Segmented<Tool> label="Calculator" value={tool} onChange={setTool}
          options={[{ value: 'steel', label: 'Steel' }, { value: 'tiles', label: 'Tiles' }, { value: 'conc', label: 'Concrete' }]} />
      </View>

      <View accessible accessibilityLabel={`${hero.value}. ${hero.label}. ${hero.sub}`} style={[styles.hero, { backgroundImage: hero.bg, boxShadow: '0px 14px 30px rgba(0,0,0,0.18)' }]}>
        <AppText variant="label" style={{ color: 'rgba(255,255,255,0.9)', fontSize: 14 }}>{hero.label}</AppText>
        <AppText numeric style={{ color: '#FFFFFF', fontSize: 46, lineHeight: 50, fontFamily: font.bold, letterSpacing: -1.6 }}>{hero.value}</AppText>
        <AppText style={{ color: 'rgba(255,255,255,0.92)', fontSize: 14 }}>{hero.sub}</AppText>
      </View>

      {tool === 'steel' ? (
        <Card padded style={{ gap: 14 }}>
          <AppText variant="label" tone="ink3">Bar diameter (mm)</AppText>
          <View style={styles.dias} accessibilityRole="radiogroup" accessibilityLabel="Bar diameter">
            {DIAS.map((d) => {
              const on = d === dia;
              return (
                <Pressable key={d} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${d} millimetre`} onPress={() => setDia(d)}
                  style={[styles.dia, { borderColor: on ? colors.ink : colors.line, backgroundColor: on ? colors.ink : 'transparent' }]}>
                  <AppText style={{ fontSize: 16, fontFamily: font.bold, color: on ? colors.canvas : colors.ink }}>{d}</AppText>
                </Pressable>
              );
            })}
          </View>
        </Card>
      ) : (
        <Card style={{ paddingVertical: 16, gap: 10 }}>
          <AppText variant="label" tone="ink3" style={{ paddingHorizontal: 16 }}>{tool === 'tiles' ? 'Tile size' : 'Grade'}</AppText>
          {tool === 'tiles' ? (
            <FilterChips<TileSize> label="Tile size" value={size} onChange={setSize}
              options={(Object.keys(TILE_SIZES) as TileSize[]).map((k) => ({ value: k, label: TILE_SIZES[k].label }))} />
          ) : (
            <FilterChips<Grade> label="Grade" value={grade} onChange={setGrade}
              options={(Object.keys(GRADES) as Grade[]).map((g) => ({ value: g, label: g }))} />
          )}
        </Card>
      )}

      <Card style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
        {tool === 'steel' ? (
          <>
            <Stepper label="Number of bars" value={bars} step={1} onChange={setBars} />
            <Stepper label="Cut length (m)" value={cut} step={0.1} onChange={setCut} />
          </>
        ) : tool === 'tiles' ? (
          <>
            <Stepper label="Length (ft)" value={L} step={1} onChange={setL} />
            <Stepper label="Width (ft)" value={W} step={1} onChange={setW} />
            <Stepper label="Wastage (%)" value={waste} step={1} onChange={setWaste} />
          </>
        ) : (
          <>
            <Stepper label="Length (m)" value={cl} step={0.5} onChange={setCl} />
            <Stepper label="Width (m)" value={cb} step={0.5} onChange={setCb} />
            <Stepper label="Depth (m)" value={cd} step={0.01} onChange={setCd} />
          </>
        )}
      </Card>

      <Card style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
        {outs.map((o, i) => (
          <View key={o.k} style={[styles.out, i < outs.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }]}>
            <AppText tone="ink3">{o.k}</AppText>
            <AppText numeric style={{ fontFamily: font.bold }}>{o.v}</AppText>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { marginHorizontal: 16, padding: 22, borderRadius: 24, gap: 4 },
  dias: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dia: { width: '22.5%', flexGrow: 1, height: 44, borderRadius: radius.control, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  out: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 },
});
