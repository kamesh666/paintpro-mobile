import { Share } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import ColourIdeasScreen from '@/app/(app)/more/colour-ideas';
import { ThemeProvider } from '@/theme/ThemeProvider';

const mockLook = jest.fn();
const mockToggle = jest.fn();
jest.mock('./photoLook', () => ({ lookAtPhoto: (b: string) => mockLook(b) }));
// The shared nav bar file also holds the sync badge, which would start the real database client.
jest.mock('@/data/SyncProvider', () => ({ useSync: () => ({}) }));
jest.mock('./savedShades', () => ({ useSavedShades: () => ({ saved: {}, toggle: mockToggle }) }));
jest.mock('@/data/repositories/sitesRepo', () => ({ useSites: () => ({ data: [{ id: 's1', site_name: 'Lake View', status: 'Ongoing' }] }) }));
jest.mock('@/components/Toast', () => ({ useToast: () => ({ ok: jest.fn() }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: async () => ({ canceled: false, assets: [{ uri: 'file://a.jpg', width: 900 }] }),
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: () => ({ resize: () => ({ renderAsync: async () => ({ saveAsync: async () => ({ uri: 'file://b.jpg', base64: 'abc' }) }) }) }) },
}));

// The first render loads the whole screen and the shade catalogue, which is slow on a cold or busy machine.
jest.setTimeout(20000);

describe('Colour ideas screen', () => {
  beforeEach(() => { mockLook.mockReset(); mockToggle.mockReset(); });

  const choosePhoto = async () => {
    await render(<ThemeProvider><ColourIdeasScreen /></ThemeProvider>);
    await fireEvent.press(screen.getByText('Gallery'));
  };

  it('goes from a photo to real shades, and saves each shade once', async () => {
    mockLook.mockReturnValue({ light: 'medium', keep: [{ hex: '#7A5230', share: 0.3 }] });
    await choosePhoto();
    await waitFor(() => expect(screen.getByLabelText('Chosen photo')).toBeTruthy());
    expect(mockLook).toHaveBeenCalledWith('abc');
    await fireEvent.press(screen.getByText('Suggest colours'));
    expect(screen.getAllByText('Save shades')).toHaveLength(3);

    await fireEvent.press(screen.getByText('Berger'));
    expect(screen.getAllByText(/^Berger · /)).toHaveLength(12);

    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await fireEvent.press(screen.getAllByText('Share')[0]);
    expect((share.mock.calls[0][0] as { message: string }).message).toContain('Main walls: Berger');

    await fireEvent.press(screen.getAllByText('Save shades')[0]);
    await fireEvent.press(screen.getByText('Lake View'));
    const ids = mockToggle.mock.calls.map((c) => c[1]);
    expect(mockToggle.mock.calls.every((c) => c[0] === 's1')).toBe(true);
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(ids).toHaveLength(new Set(ids).size);
  });

  it('follows the chosen colour, and pages through more ideas', async () => {
    mockLook.mockReturnValue({ light: 'medium', keep: [] });
    await choosePhoto();
    await waitFor(() => expect(screen.getByLabelText('Chosen photo')).toBeTruthy());
    await fireEvent.press(screen.getByText('Blue'));
    await fireEvent.press(screen.getByText('Suggest colours'));
    expect(screen.getAllByText(/Built around blue/)).toHaveLength(3);
    const names = () => screen.getAllByRole('header').map((h) => JSON.stringify(h.props.children));
    const first = names();
    await fireEvent.press(screen.getByText('More ideas'));
    expect(names()).not.toEqual(first);
    await fireEvent.press(screen.getByText('More ideas'));
    await fireEvent.press(screen.getByText('Back to first'));
    expect(names()).toEqual(first);
  });

  it('says so when a photo cannot be read', async () => {
    mockLook.mockImplementation(() => { throw new Error('bad'); });
    await choosePhoto();
    await waitFor(() => expect(screen.getByText(/Couldn't open that photo/)).toBeTruthy());
    expect(screen.queryByLabelText('Chosen photo')).toBeNull();
  });
});
