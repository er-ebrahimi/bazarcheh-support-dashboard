import { useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type { AttentionRow } from '../types';
import { requestDraft } from '../api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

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

function rowTone(minutes: number): string {
  if (minutes <= 0) {
    return 'border-s-destructive/70 bg-destructive/[0.035]';
  }
  if (minutes <= 30) {
    return 'border-s-amber-500 bg-amber-50/40';
  }
  return 'border-s-primary/40 bg-card';
}

function timeTone(minutes: number): string {
  if (minutes <= 0) {
    return 'border-destructive/25 bg-destructive/10 text-destructive';
  }
  if (minutes <= 30) {
    return 'border-amber-300 bg-amber-100 text-amber-900';
  }
  return 'border-secondary bg-secondary text-secondary-foreground';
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
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
            <BellRing className="size-4" />
          </span>
          نیاز به توجه
          <span
            data-testid="attention-total"
            className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground tabular-nums"
          >
            {rows.length}
          </span>
        </h2>
        <span className="hidden text-xs text-muted-foreground sm:inline">
          مرتب‌شده از بیشترین تأخیر
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card/70 px-6 py-10 text-center">
          <CheckCircle2 className="size-8 text-primary/70" />
          <p className="text-sm font-medium">موردی نیاز به توجه ندارد</p>
          <p className="text-xs text-muted-foreground">
            پیام‌های فوری بدون پاسخ اینجا نمایش داده می‌شوند.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const draft = drafts[row.message_id];
            return (
              <li
                key={row.message_id}
                data-testid="attention-row"
                data-message-id={row.message_id}
                data-business-minutes-left={row.minutes_left}
                className={`rounded-2xl border border-border/70 border-s-4 p-4 shadow-sm transition-shadow hover:shadow-md ${rowTone(row.minutes_left)}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <code
                        dir="ltr"
                        className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                      >
                        {row.message_id}
                      </code>
                      {row.order_ref && (
                        <code
                          dir="ltr"
                          className="rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] font-medium"
                        >
                          {row.order_ref}
                        </code>
                      )}
                      <Badge variant="outline" className="text-[10px]">
                        {row.category}
                      </Badge>
                    </div>
                    <h3
                      dir="auto"
                      className="text-sm font-semibold leading-6 text-foreground"
                    >
                      {row.subject || 'بدون موضوع'}
                    </h3>
                    <p
                      dir="auto"
                      className="line-clamp-2 text-sm leading-6 text-muted-foreground"
                    >
                      {row.body}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={`gap-1.5 px-2.5 py-1 text-[11px] ${timeTone(row.minutes_left)}`}
                  >
                    <Clock className="size-3.5" />
                    {describe(row.minutes_left)}
                  </Badge>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    دریافت:{' '}
                    {new Date(row.received_at).toLocaleString('fa-IR')}
                    <span className="mx-1 text-border">|</span>
                    <span>سفارش: {row.order_ref ?? 'نامشخص'}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="draft-button"
                    disabled={busy === row.message_id}
                    className="h-8 gap-1.5 bg-card shadow-xs"
                    onClick={() => onDraft(row)}
                  >
                    {busy === row.message_id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="size-3.5 text-primary" />
                    )}
                    {busy === row.message_id
                      ? 'در حال نوشتن...'
                      : 'پیش‌نویس پاسخ'}
                  </Button>
                </div>

                {draft && draft.warning !== null && (
                  <div
                    role="alert"
                    data-testid="draft-warning"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive"
                  >
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <div className="space-y-0.5">
                      <p className="font-medium">پیش‌نویس امن ساخته نشد</p>
                      <p className="text-xs leading-5 opacity-90">
                        {draft.warning}
                      </p>
                    </div>
                  </div>
                )}

                {draft && draft.warning === null && (
                  <div className="draft-box mt-3 space-y-2 rounded-xl border border-border/70 bg-muted/30 p-3">
                    <Textarea
                      data-testid="draft-text"
                      dir="auto"
                      value={draft.text}
                      onChange={(e) =>
                        updateDraft(row.message_id, e.target.value)
                      }
                      className="bg-card text-sm leading-6"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        قبل از ارسال ویرایش و تأیید کنید؛ متن فقط کپی می‌شود.
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        data-testid="draft-approve"
                        className="h-8 gap-1.5"
                        onClick={() => approveDraft(row.message_id)}
                      >
                        <Copy className="size-3.5" />
                        تأیید و کپی
                      </Button>
                    </div>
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
