import { MessageSquare, ShieldAlert } from 'lucide-react';
import type { Message } from '../types';
import { formatDate } from '../format';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const MAX_ROWS = 200;

const CATEGORY_LABELS: Record<string, string> = {
  delivery: 'تحویل',
  payment: 'پرداخت',
  refund: 'بازگشت وجه',
  product_quality: 'کیفیت کالا',
  account: 'حساب کاربری',
  other: 'سایر',
};

function renderBody(body: string) {
  const parts = body.split(/(BZ-[0-9]+)/g);
  return parts.map((part, index) =>
    /^BZ-[0-9]+$/.test(part) ? (
      <code
        key={index}
        dir="ltr"
        className="mx-0.5 rounded bg-primary/10 px-1 py-0.5 text-[11px] font-medium text-primary"
      >
        {part}
      </code>
    ) : (
      <span key={index}>{part}</span>
    ),
  );
}

export default function MessagesTable({ messages }: { messages: Message[] }) {
  const rows = messages.slice(0, MAX_ROWS);
  return (
    <Card className="border-border/70 bg-card/90 shadow-sm backdrop-blur">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-3 text-base">
          <span className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-secondary text-secondary-foreground">
              <MessageSquare className="size-4" />
            </span>
            پیام‌ها
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {messages.length.toLocaleString()}
            </span>
          </span>
          <span className="text-[11px] font-normal text-muted-foreground">
            نمایش {rows.length.toLocaleString()} پیام
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-0 pt-2">
        {messages.length > MAX_ROWS && (
          <p className="px-6 pb-3 text-xs text-muted-foreground">
            نمایش {MAX_ROWS} پیام اول از {messages.length.toLocaleString()}{' '}
            پیام.
          </p>
        )}
        <div className="max-h-[34rem] overflow-auto border-y border-border/60">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 z-10 bg-muted/80 backdrop-blur">
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-start font-semibold">شناسه</TableHead>
                <TableHead className="text-start font-semibold">دسته</TableHead>
                <TableHead className="text-start font-semibold">سفارش</TableHead>
                <TableHead className="text-start font-semibold">کانال</TableHead>
                <TableHead className="text-start font-semibold">دریافت</TableHead>
                <TableHead className="text-start font-semibold">موضوع</TableHead>
                <TableHead className="text-start font-semibold">متن</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((m) => (
                <TableRow key={m.message_id} className="hover:bg-muted/40">
                  <TableCell className="align-top whitespace-nowrap">
                    <span className="flex items-center gap-1.5">
                      <code dir="ltr">{m.message_id}</code>
                      {m.is_urgent && (
                        <ShieldAlert
                          className="size-3.5 text-destructive"
                          aria-label="فوری"
                        />
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="align-top whitespace-nowrap">
                    <Badge variant="secondary" className="text-[10px]">
                      {CATEGORY_LABELS[m.category] ?? m.category}
                    </Badge>
                  </TableCell>
                  <TableCell className="align-top whitespace-nowrap">
                    {m.order_ref ? (
                      <code
                        dir="ltr"
                        className="rounded bg-muted px-1.5 py-0.5 text-[11px]"
                      >
                        {m.order_ref}
                      </code>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="align-top whitespace-nowrap text-muted-foreground">
                    {m.channel}
                  </TableCell>
                  <TableCell
                    className="align-top whitespace-nowrap text-[11px] text-muted-foreground"
                    dir="ltr"
                  >
                    {formatDate(m.received_at)}
                  </TableCell>
                  <TableCell
                    dir="auto"
                    className="min-w-40 align-top font-medium"
                  >
                    {m.subject}
                  </TableCell>
                  <TableCell
                    dir="auto"
                    className="min-w-64 max-w-md align-top whitespace-normal leading-6 text-muted-foreground"
                  >
                    {renderBody(m.body)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
