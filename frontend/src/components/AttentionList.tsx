import { useState } from 'react';
import type { AttentionRow } from '../types';
import { requestDraft } from '../api';

interface DraftState {
  text: string;
  warning: string | null;
}

function describe(minutes: number): string {
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const t = h > 0 ? `${h} ساعت و ${m} دقیقه` : `${m} دقیقه`;
  return minutes > 0 ? `${t} باقی مانده` : `${t} گذشته`;
}

export default function AttentionList({ rows }: { rows: AttentionRow[] }) {
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [busy, setBusy] = useState<string | null>(null);

  async function onDraft(row: AttentionRow) {
    setBusy(row.message_id);
    try {
      const response = await requestDraft({
        message_id: row.message_id,
        customer_id: row.customer_id,
        subject: row.subject,
        body: row.body,
      });
      if (response.blocked) {
        setDrafts((prev) => ({
          ...prev,
          [row.message_id]: {
            text: '',
            warning:
              response.warnings.length > 0
                ? response.warnings.join('، ')
                : 'پیش‌نویس امن ساخته نشد',
          },
        }));
      } else {
        setDrafts((prev) => ({
          ...prev,
          [row.message_id]: { text: response.draft, warning: null },
        }));
      }
    } catch (e) {
      setDrafts((prev) => ({
        ...prev,
        [row.message_id]: {
          text: '',
          warning: e instanceof Error ? e.message : 'خطا در ساخت پیش‌نویس',
        },
      }));
    } finally {
      setBusy(null);
    }
  }

  function updateDraft(messageId: string, text: string) {
    setDrafts((prev) => ({
      ...prev,
      [messageId]: { text, warning: null },
    }));
  }

  function approveDraft(messageId: string) {
    const text = drafts[messageId]?.text ?? '';
    void navigator.clipboard?.writeText(text);
  }

  return (
    <section className="card">
      <h2>
        نیاز به توجه (<span data-testid="attention-total">{rows.length}</span>)
      </h2>
      {rows.length === 0 ? (
        <p className="muted">موردی نیاز به توجه ندارد.</p>
      ) : (
        <ul className="attention-list">
          {rows.map((row) => {
            const draft = drafts[row.message_id];
            return (
              <li
                key={row.message_id}
                data-testid="attention-row"
                data-message-id={row.message_id}
                data-business-minutes-left={row.minutes_left}
              >
                <code>{row.message_id}</code>{' '}
                <span dir="auto">{row.subject}</span>
                <p dir="auto" className="attention-body">
                  {row.body}
                </p>
                <div className="attention-meta">
                  دریافت: {new Date(row.received_at).toLocaleString('fa-IR')}{' '}
                  - {describe(row.minutes_left)}
                </div>
                <button
                  type="button"
                  data-testid="draft-button"
                  disabled={busy === row.message_id}
                  onClick={() => onDraft(row)}
                >
                  {busy === row.message_id
                    ? 'در حال نوشتن...'
                    : 'پیش‌نویس پاسخ'}
                </button>
                {draft && draft.warning !== null && (
                  <p className="error" role="alert" data-testid="draft-warning">
                    {draft.warning}
                  </p>
                )}
                {draft && draft.warning === null && (
                  <div className="draft-box">
                    <textarea
                      data-testid="draft-text"
                      dir="auto"
                      value={draft.text}
                      onChange={(e) =>
                        updateDraft(row.message_id, e.target.value)
                      }
                    />
                    <button
                      type="button"
                      data-testid="draft-approve"
                      onClick={() => approveDraft(row.message_id)}
                    >
                      تأیید و کپی
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
