"use client";

import { Cell, Label, Pie, PieChart } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

export type DonutSlice = { key: string; label: string; value: number };

// Brand chart colours, plus the light accent blue as a 6th so categories never repeat.
const PALETTE = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--brand-blue)",
];

type DonutChartProps = {
  data: DonutSlice[];
  centerLabel: string;
  centerValue: string;
};

/** Donut with a centre total and a legend list underneath. */
export function DonutChart({ data, centerLabel, centerValue }: DonutChartProps) {
  const config = Object.fromEntries(
    data.map((slice, index) => [
      slice.key,
      { label: slice.label, color: PALETTE[index % PALETTE.length] },
    ]),
  ) satisfies ChartConfig;

  return (
    <div className="space-y-4">
      <ChartContainer config={config} className="mx-auto aspect-square h-52">
        <PieChart>
          <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel nameKey="key" />} />
          <Pie data={data} dataKey="value" nameKey="key" innerRadius={62} outerRadius={88} strokeWidth={4}>
            {data.map((slice) => (
              <Cell key={slice.key} fill={`var(--color-${slice.key})`} />
            ))}
            <Label
              content={({ viewBox }) => {
                if (!viewBox || !("cx" in viewBox)) return null;
                return (
                  <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                    <tspan x={viewBox.cx} y={viewBox.cy} className="fill-ink text-lg font-medium">
                      {centerValue}
                    </tspan>
                    <tspan x={viewBox.cx} y={(viewBox.cy ?? 0) + 20} className="fill-ink-subtle text-xs">
                      {centerLabel}
                    </tspan>
                  </text>
                );
              }}
            />
          </Pie>
        </PieChart>
      </ChartContainer>

      <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        {data.map((slice, index) => (
          <li key={slice.key} className="flex items-center gap-2 text-ink-muted">
            <span
              className="size-2.5 rounded-sm"
              style={{ background: PALETTE[index % PALETTE.length] }}
            />
            {slice.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
