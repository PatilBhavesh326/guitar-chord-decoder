import { render, screen } from '@testing-library/react-native';

import { HomeScreen } from './home-screen';

describe('HomeScreen', () => {
  it('shows the app title as a header', async () => {
    await render(<HomeScreen />);

    expect(screen.getByRole('header', { name: 'Chord Decoder' })).toBeOnTheScreen();
  });

  it('describes what the app does', async () => {
    await render(<HomeScreen />);

    expect(screen.getByText('Play a chord and see its name.')).toBeOnTheScreen();
  });
});
