import { act, fireEvent, render, screen } from '@testing-library/react';
import App from './App';
import { analyze, requestDraft } from './api';
import { ANALYZE_RESULT, ATTENTION, NOW_ISO } from './__fixtures__/edgeMessages';

vi.mock('./api', () => ({
  analyze: vi.fn(),
  requestDraft: vi.fn(),
}));

const mockedAnalyze = vi.mocked(analyze);
const mockedDraft = vi.mocked(requestDraft);

function csvFile(name = 'edge.csv'): File {
  return new File(['message_id\n'], name, { type: 'text/csv' });
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

async function loadApp(result: unknown = ANALYZE_RESULT) {
  mockedAnalyze.mockResolvedValueOnce(result as never);
  render(<App />);
  fireEvent.change(screen.getByTestId('upload-input'), {
    target: { files: [csvFile()] },
  });
  await act(async () => {
    fireEvent.click(screen.getByTestId('analyze-button'));
  });
  await flush();
  await flush();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW_ISO));
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('attention list', () => {
  it('F-LIST-1 renders all attention rows including not-yet-overdue', async () => {
    await loadApp();
    const rows = screen.getAllByTestId('attention-row');
    expect(rows).toHaveLength(ATTENTION.length);
    const ids = rows.map((r) => r.getAttribute('data-message-id'));
    expect(ids).toContain('M-ALMOST');
    expect(ids).toContain('M-EXACT');
  });

  it('F-LIST-2 sorts most overdue first then closest, with integer left', async () => {
    await loadApp();
    const rows = screen.getAllByTestId('attention-row');
    expect(rows.map((r) => r.getAttribute('data-message-id'))).toEqual(
      ATTENTION.map((a) => a.message_id),
    );
    expect(
      rows.map((r) => Number(r.getAttribute('data-business-minutes-left'))),
    ).toEqual(ATTENTION.map((a) => a.business_minutes_left));
  });

  it('F-LIST-3 ticks live without refetching or calling drafts', async () => {
    await loadApp();
    const almost = screen
      .getAllByTestId('attention-row')
      .find((r) => r.getAttribute('data-message-id') === 'M-ALMOST')!;
    expect(almost).toHaveAttribute('data-business-minutes-left', '1');
    expect(screen.getByTestId('urgent-count')).toHaveTextContent('4');

    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });

    expect(
      screen
        .getAllByTestId('attention-row')
        .find((r) => r.getAttribute('data-message-id') === 'M-ALMOST'),
    ).toHaveAttribute('data-business-minutes-left', '0');
    expect(screen.getByTestId('urgent-count')).toHaveTextContent('5');
    expect(mockedAnalyze).toHaveBeenCalledTimes(1);
    expect(mockedDraft).not.toHaveBeenCalled();
  });

  it('F-LIST-4 counts overdue separate from total attention rows', async () => {
    await loadApp();
    expect(screen.getByTestId('urgent-count')).toHaveTextContent('4');
    expect(screen.getByTestId('attention-total')).toHaveTextContent('5');
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByTestId('urgent-count')).toHaveTextContent('5');
    expect(screen.getByTestId('attention-total')).toHaveTextContent('5');
  });
});

describe('draft replies', () => {
  it('F-DRF-1 requests a draft only after clicking the button', async () => {
    mockedDraft.mockResolvedValue({
      message_id: 'M-EXACT',
      draft: 'Hello',
      language: 'en',
      blocked: false,
      warnings: [],
    });
    await loadApp();
    expect(mockedDraft).not.toHaveBeenCalled();
    const row = screen
      .getAllByTestId('attention-row')
      .find((r) => r.getAttribute('data-message-id') === 'M-EXACT')!;
    await act(async () => {
      fireEvent.click(
        row.querySelector('[data-testid="draft-button"]') as HTMLElement,
      );
    });
    await flush();
    expect(mockedDraft).toHaveBeenCalledTimes(1);
    expect(mockedDraft.mock.calls[0][0]).toMatchObject({
      message_id: 'M-EXACT',
    });
  });

  it('F-DRF-2 edits in a textarea and approve copies edited text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    mockedDraft.mockResolvedValue({
      message_id: 'M-EXACT',
      draft: 'Hello',
      language: 'en',
      blocked: false,
      warnings: [],
    });
    await loadApp();
    const row = screen
      .getAllByTestId('attention-row')
      .find((r) => r.getAttribute('data-message-id') === 'M-EXACT')!;
    await act(async () => {
      fireEvent.click(
        row.querySelector('[data-testid="draft-button"]') as HTMLElement,
      );
    });
    await flush();
    const textarea = screen.getByTestId('draft-text');
    expect(textarea.tagName).toBe('TEXTAREA');
    fireEvent.change(textarea, { target: { value: 'Edited reply' } });
    await act(async () => {
      fireEvent.click(row.querySelector('[data-testid="draft-approve"]') as HTMLElement);
    });
    expect(writeText).toHaveBeenCalledWith('Edited reply');
  });

  it('F-DRF-3 blocked or failed draft shows a warning', async () => {
    mockedDraft.mockResolvedValueOnce({
      message_id: 'M-OLD',
      draft: '',
      language: 'en',
      blocked: true,
      warnings: ['unsafe promise'],
    });
    await loadApp();
    const rows = screen.getAllByTestId('attention-row');
    const oldRow = rows.find((r) => r.getAttribute('data-message-id') === 'M-OLD')!;
    await act(async () => {
      fireEvent.click(
        oldRow.querySelector('[data-testid="draft-button"]') as HTMLElement,
      );
    });
    await flush();
    expect(screen.getByTestId('draft-warning')).toBeInTheDocument();
    expect(screen.queryByDisplayValue(/refund/i)).toBeNull();

    mockedDraft.mockRejectedValueOnce(new Error('network down'));
    const exactRow = rows.find(
      (r) => r.getAttribute('data-message-id') === 'M-EXACT',
    )!;
    await act(async () => {
      fireEvent.click(
        exactRow.querySelector('[data-testid="draft-button"]') as HTMLElement,
      );
    });
    await flush();
    expect(screen.getAllByTestId('draft-warning').length).toBeGreaterThan(0);
  });

  it('F-DRF-4 keeps dir=auto and resets drafts on a new upload', async () => {
    mockedDraft.mockResolvedValue({
      message_id: 'M-EXACT',
      draft: 'Hello',
      language: 'en',
      blocked: false,
      warnings: [],
    });
    await loadApp();
    const row = screen
      .getAllByTestId('attention-row')
      .find((r) => r.getAttribute('data-message-id') === 'M-EXACT')!;
    await act(async () => {
      fireEvent.click(
        row.querySelector('[data-testid="draft-button"]') as HTMLElement,
      );
    });
    await flush();
    expect(screen.getByTestId('draft-text')).toHaveAttribute('dir', 'auto');

    mockedAnalyze.mockResolvedValueOnce(ANALYZE_RESULT as never);
    fireEvent.change(screen.getByTestId('upload-input'), {
      target: { files: [csvFile('second.csv')] },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('analyze-button'));
    });
    await flush();
    await flush();
    expect(screen.queryByTestId('draft-text')).toBeNull();
  });
});

describe('upload and layout', () => {
  it('F-UI-1 uploads the chosen file and shows request errors', async () => {
    mockedAnalyze.mockRejectedValueOnce(new Error('bad csv'));
    render(<App />);
    expect(screen.getByTestId('upload-input')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('upload-input'), {
      target: { files: [csvFile()] },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('analyze-button'));
    });
    await flush();
    expect(mockedAnalyze).toHaveBeenCalledTimes(1);
    expect(mockedAnalyze.mock.calls[0][0]).toBeInstanceOf(File);
    expect(screen.getByText(/bad csv/)).toBeInTheDocument();
  });

  it('F-UI-2 root is RTL and message text is dir=auto', async () => {
    await loadApp();
    expect(screen.getByRole('main')).toHaveAttribute('dir', 'rtl');
    const cell = screen
      .getAllByText(/I cannot log in/)
      .map((el) => el.closest('td'))
      .find((el) => el !== null);
    expect(cell).toHaveAttribute('dir', 'auto');
  });
});
