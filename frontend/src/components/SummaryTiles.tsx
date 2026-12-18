import { AlertTriangle, Gauge, Inbox } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatPercent } from '../format';

interface Props {
  total: number;
  urgent: number;
}

export default function SummaryTiles({ total, urgent }: Props) {
  const rate = formatPercent(urgent, total);
  const hasUrgent = urgent > 0;
  return (
    <section className="grid gap-4 sm:grid-cols-3">
      <Card className="relative overflow-hidden border-border/70 bg-card/90 py-0 shadow-sm backdrop-blur">
        <CardContent className="flex items-center justify-between gap-4 p-5">
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">
              پیام‌های یکتا
            </div>
            <div
              className="text-3xl font-bold tracking-tight tabular-nums"
              data-testid="total"
            >
              {total.toLocaleString()}
            </div>
            <p className="text-[11px] text-muted-foreground">
              بدون احتساب پیام‌های تکراری
            </p>
          </div>
          <div className="grid size-12 place-items-center rounded-2xl bg-secondary text-secondary-foreground">
            <Inbox className="size-6" />
          </div>
        </CardContent>
      </Card>

      <Card
        data-testid="urgent-count"
        className={
          hasUrgent
            ? 'relative overflow-hidden border-destructive/30 bg-destructive/[0.045] py-0 shadow-sm'
            : 'relative overflow-hidden border-border/70 bg-card/90 py-0 shadow-sm'
        }
      >
        <CardContent className="flex items-center justify-between gap-4 p-5">
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">
              نیازمند پاسخ فوری
            </div>
            <div
              className={
                hasUrgent
                  ? 'text-3xl font-bold tracking-tight text-destructive tabular-nums'
                  : 'text-3xl font-bold tracking-tight tabular-nums'
              }
              data-testid="urgent"
            >
              {urgent.toLocaleString()}
            </div>
            <p className="text-[11px] text-muted-foreground">
              از تعهد دو ساعته گذشته‌اند
            </p>
          </div>
          <div
            className={
              hasUrgent
                ? 'grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive'
                : 'grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground'
            }
          >
            <AlertTriangle className="size-6" />
          </div>
        </CardContent>
      </Card>

      <Card className="relative overflow-hidden border-border/70 bg-card/90 py-0 shadow-sm backdrop-blur">
        <CardContent className="flex items-center justify-between gap-4 p-5">
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">
              سهم موارد فوری
            </div>
            <div className="flex items-center gap-2">
              <div className="text-3xl font-bold tracking-tight tabular-nums">
                {rate}
              </div>
              {hasUrgent && (
                <Badge variant="destructive" className="text-[10px]">
                  نیاز به اقدام
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              از کل پیام‌های یکتا
            </p>
          </div>
          <div className="grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <Gauge className="size-6" />
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
