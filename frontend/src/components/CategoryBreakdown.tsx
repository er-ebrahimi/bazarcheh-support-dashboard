import { PieChart } from 'lucide-react';
import { CATEGORIES, type Category } from '../types';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

interface Props {
  counts: Record<Category, number>;
  total: number;
}

const LABELS: Record<Category, string> = {
  delivery: 'تحویل و ارسال',
  payment: 'پرداخت',
  refund: 'بازگشت وجه',
  product_quality: 'کیفیت کالا',
  account: 'حساب کاربری',
  other: 'سایر',
};

const COLORS: Record<Category, string> = {
  delivery: 'bg-chart-1',
  payment: 'bg-chart-2',
  refund: 'bg-chart-3',
  product_quality: 'bg-chart-4',
  account: 'bg-chart-5',
  other: 'bg-muted-foreground/50',
};

export default function CategoryBreakdown({ counts, total }: Props) {
  return (
    <Card className="border-border/70 bg-card/90 shadow-sm backdrop-blur">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="grid size-8 place-items-center rounded-lg bg-secondary text-secondary-foreground">
            <PieChart className="size-4" />
          </span>
          دسته‌بندی موضوعی
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-2">
        <ul className="space-y-3.5">
          {CATEGORIES.map((cat) => {
            const count = counts[cat] ?? 0;
            const pct =
              total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
            const width = Math.min(100, Math.max(0, Number(pct)));
            return (
              <li key={cat}>
                <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 font-medium">
                    <span
                      className={`size-2.5 rounded-full ${COLORS[cat]}`}
                      aria-hidden="true"
                    />
                    {LABELS[cat]}
                  </span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground tabular-nums">
                      {count.toLocaleString()}
                    </span>
                    <span className="w-11 text-end tabular-nums">
                      {pct}%
                    </span>
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full transition-all ${COLORS[cat]}`}
                    style={{ width: `${width}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
