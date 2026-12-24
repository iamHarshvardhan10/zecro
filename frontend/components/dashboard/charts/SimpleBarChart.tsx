"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatCompactCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

type ChartRow = Record<string, string | number>;

type SimpleBarChartProps = {
  data: ChartRow[];
  /** Field shown on the X axis. */
  categoryKey: string;
  /** One entry per bar series; colours come from the config. */
  config: ChartConfig;
  /** Format Y values as currency (default) or plain numbers. */
  valueFormat?: "currency" | "number";
  /** Custom Y-axis labels (e.g. rupees); overrides valueFormat. */
  tickFormatter?: (value: number) => string;
  showLegend?: boolean;
  className?: string;
};

/** Grouped bar chart. Series are derived from the keys of `config`. */
export function SimpleBarChart({
  data,
  categoryKey,
  config,
  valueFormat = "currency",
  tickFormatter,
  showLegend = false,
  className,
}: SimpleBarChartProps) {
  const seriesKeys = Object.keys(config);

  return (
    <ChartContainer config={config} className={cn("aspect-auto h-64 w-full", className)}>
      <BarChart data={data} margin={{ left: 4, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey={categoryKey} tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={56}
          tickFormatter={
            tickFormatter ??
            ((value: number) => (valueFormat === "currency" ? formatCompactCurrency(value) : String(value)))
          }
        />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        {seriesKeys.map((key) => (
          <Bar key={key} dataKey={key} fill={`var(--color-${key})`} radius={[6, 6, 0, 0]} maxBarSize={36} />
        ))}
        {showLegend && <ChartLegend content={<ChartLegendContent />} />}
      </BarChart>
    </ChartContainer>
  );
}
