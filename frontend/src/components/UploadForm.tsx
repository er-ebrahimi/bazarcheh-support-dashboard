import { useState, type FormEvent } from 'react';
import {
  FileCheck2,
  FileSpreadsheet,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  onSubmit: (file: File, now?: string) => void;
  loading: boolean;
}

export default function UploadForm({ onSubmit, loading }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [now, setNow] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    // datetime-local has no zone; treat the entered value as UTC
    onSubmit(file, now ? `${now}:00Z` : undefined);
  }

  return (
    <form onSubmit={submit}>
      <Card className="border-border/70 bg-card/95 shadow-md backdrop-blur">
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
            <div className="min-w-0 flex-1 space-y-2">
              <Label
                htmlFor="csv-upload"
                className="flex items-center gap-1.5 text-sm font-medium"
              >
                <FileSpreadsheet className="size-4 text-primary" />
                فایل CSV خروجی پشتیبانی
              </Label>
              <Input
                id="csv-upload"
                data-testid="upload-input"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="h-11 cursor-pointer bg-card py-2 file:me-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-secondary-foreground hover:file:bg-secondary/80"
              />
            </div>
            <div className="w-full space-y-2 lg:w-60">
              <Label
                htmlFor="now-override"
                className="text-sm font-medium text-muted-foreground"
              >
                زمان مبنا (UTC، اختیاری)
              </Label>
              <Input
                id="now-override"
                type="datetime-local"
                value={now}
                onChange={(e) => setNow(e.target.value)}
                className="h-11 bg-card"
              />
            </div>
            <Button
              type="submit"
              size="lg"
              data-testid="analyze-button"
              disabled={!file || loading}
              className="h-11 shrink-0 gap-2 px-6 shadow-sm"
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              {loading ? 'در حال تحلیل...' : 'تحلیل پیام‌ها'}
            </Button>
          </div>
          {file && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
              <FileCheck2 className="size-3.5 text-primary" />
              {file.name}
            </p>
          )}
        </CardContent>
      </Card>
    </form>
  );
}
