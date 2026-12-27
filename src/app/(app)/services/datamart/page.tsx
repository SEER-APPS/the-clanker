"use client";

import { useMemo, useState } from "react";
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import { Bar, Line } from "react-chartjs-2";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  type DataMartCatalogBundle,
  type DataMartSettings,
  useGetDataMartCatalogQuery,
  useGetDataMartLaneQuery,
  useGetDataMartSummaryQuery,
  useGetDataMartTransactionsQuery,
  useReconcileDataMartOrderMutation,
  useSampleDataMartLaneMutation,
  useUpdateDataMartSettingsMutation,
} from "@/store/admin-api";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatAdminMutationError } from "@/lib/admin-api-envelope";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Tooltip, Filler);

/** Same rule as core's computeDataMartRetailGhs, so the preview matches what customers will pay. */
function retailFor(wholesale: number, rule: { markupPercent: number; minMarginGhs: number; roundToGhs: number }): number {
  const percent = Number.isFinite(rule.markupPercent) ? Math.max(0, rule.markupPercent) : 0;
  const minMargin = Number.isFinite(rule.minMarginGhs) ? Math.max(0, rule.minMarginGhs) : 0;
  const raw = Math.max(wholesale * (1 + percent / 100), wholesale + minMargin);
  const step = Number.isFinite(rule.roundToGhs) && rule.roundToGhs > 0 ? rule.roundToGhs : 0.01;
  const stepCents = Math.round(step * 100);
  return Math.round(Math.ceil(Math.round(raw * 100) / stepCents) * stepCents) / 100;
}

const ghs = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `₵${n.toFixed(2)}`);

function hoursLabel(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) {
    return "—";
  }
  if (minutes < 60) {
    return `${minutes} min`;
  }
  return `${(minutes / 60).toFixed(1)} h`;
}

const LEVEL_TEXT: Record<string, string> = {
  normal: "Normal",
  slow: "Slow — buyers see an ETA",
  stalled: "Stalled — still on sale, ops alerted",
  unknown: "No reading yet",
};

const UNAVAILABLE_TEXT: Record<string, string> = {
  not_configured: "API key not set",
  disabled: "Switched off",
  balance_unavailable: "Couldn't read wallet",
  low_balance: "Wallet below minimum",
  slow_lane: "Lane slower than limit",
};

type Draft = {
  markupPercent: string;
  minMarginGhs: string;
  roundToGhs: string;
  minWalletBalanceGhs: string;
  lowBalanceAlertGhs: string;
  maxDeliveryWaitHours: string;
};

function draftFrom(settings: DataMartSettings): Draft {
  return {
    markupPercent: String(settings.markupPercent),
    minMarginGhs: String(settings.minMarginGhs),
    roundToGhs: String(settings.roundToGhs),
    minWalletBalanceGhs: String(settings.minWalletBalanceGhs),
    lowBalanceAlertGhs: String(settings.lowBalanceAlertGhs),
    maxDeliveryWaitHours: String(Math.round((settings.maxDeliveryWaitMinutes / 60) * 10) / 10),
  };
}

export default function DataMartAdminPage(): React.ReactElement {
  const { data: summary, isFetching: loadingSummary, refetch: refetchSummary } = useGetDataMartSummaryQuery();
  const { data: catalog, isFetching: loadingCatalog, refetch: refetchCatalog, error: catalogError } =
    useGetDataMartCatalogQuery();
  const [hours, setHours] = useState(48);
  const { data: lane } = useGetDataMartLaneQuery({ hours }, { pollingInterval: 60_000 });
  const { data: txData } = useGetDataMartTransactionsQuery({ page: 1, per_page: 20 });
  const [saveSettings, { isLoading: saving }] = useUpdateDataMartSettingsMutation();
  const [sampleLane, { isLoading: sampling }] = useSampleDataMartLaneMutation();
  const [reconcileOrder] = useReconcileDataMartOrderMutation();

  const settings = summary?.settings ?? catalog?.settings ?? null;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftFromUpdatedAt, setDraftFromUpdatedAt] = useState<string | null>(null);
  if (settings && settings.updatedAt !== draftFromUpdatedAt) {
    setDraft(draftFrom(settings));
    setDraftFromUpdatedAt(settings.updatedAt);
  }

  const [network, setNetwork] = useState<string>("YELLO");

  const rule = useMemo(
    () => ({
      markupPercent: Number.parseFloat(draft?.markupPercent ?? "") || 0,
      minMarginGhs: Number.parseFloat(draft?.minMarginGhs ?? "") || 0,
      roundToGhs: Number.parseFloat(draft?.roundToGhs ?? "") || 0.01,
    }),
    [draft],
  );
  const pricingChanged =
    !!settings &&
    (rule.markupPercent !== settings.markupPercent ||
      rule.minMarginGhs !== settings.minMarginGhs ||
      rule.roundToGhs !== settings.roundToGhs);

  const rows = useMemo(() => {
    const all = catalog?.bundles ?? [];
    return all
      .filter((b) => b.network === network)
      .map((b: DataMartCatalogBundle) => {
        const preview = retailFor(b.wholesale_ghs, rule);
        const regular = b.regular_wholesale_ghs !== null ? retailFor(b.regular_wholesale_ghs, rule) : null;
        return {
          ...b,
          preview,
          previewMargin: Math.round((preview - b.wholesale_ghs) * 100) / 100,
          // Seer's usual price for this bundle once the promo ends.
          regularPreview: regular !== null && regular > preview ? regular : null,
        };
      });
  }, [catalog, network, rule]);

  const totals = useMemo(() => {
    if (rows.length === 0) {
      return null;
    }
    const avgPct = rows.reduce((s, r) => s + r.previewMargin / r.wholesale_ghs, 0) / rows.length;
    return { avgPct: Math.round(avgPct * 1000) / 10 };
  }, [rows]);

  async function handleSave(extra: Record<string, unknown> = {}): Promise<void> {
    if (!draft) {
      return;
    }
    try {
      await saveSettings({
        markup_percent: rule.markupPercent,
        min_margin_ghs: rule.minMarginGhs,
        round_to_ghs: rule.roundToGhs,
        min_wallet_balance_ghs: Number.parseFloat(draft.minWalletBalanceGhs) || 0,
        low_balance_alert_ghs: Number.parseFloat(draft.lowBalanceAlertGhs) || 0,
        max_delivery_wait_minutes: Math.round((Number.parseFloat(draft.maxDeliveryWaitHours) || 4) * 60),
        ...extra,
      }).unwrap();
      toast.success("Saved. New prices apply to the next bundle list and every new order.");
      void refetchCatalog();
    } catch (error) {
      toast.error(formatAdminMutationError(error));
    }
  }

  async function handleToggleEnabled(next: boolean): Promise<void> {
    try {
      await saveSettings({ enabled: next }).unwrap();
      toast.success(next ? "DataMart bundles are on sale." : "DataMart bundles are off.");
    } catch (error) {
      toast.error(formatAdminMutationError(error));
    }
  }

  async function handleSample(): Promise<void> {
    try {
      await sampleLane().unwrap();
      toast.success("Lane reading taken.");
    } catch (error) {
      toast.error(formatAdminMutationError(error));
    }
  }

  async function handleReconcile(orderId: string): Promise<void> {
    try {
      const result = (await reconcileOrder(orderId).unwrap()) as { data?: { outcome?: string }; outcome?: string };
      toast.success(`Order is now: ${result.outcome ?? result.data?.outcome ?? "checked"}`);
    } catch (error) {
      toast.error(formatAdminMutationError(error));
    }
  }

  const samples = lane?.history.samples ?? [];
  const waitChart = {
    labels: samples.map((s) =>
      new Date(s.at).toLocaleString("en-GB", { timeZone: "Africa/Accra", day: "2-digit", hour: "2-digit", minute: "2-digit" }),
    ),
    datasets: [
      {
        label: "Expected wait for a new order (hours)",
        data: samples.map((s) => (s.expected_wait_minutes === null ? null : s.expected_wait_minutes / 60)),
        borderColor: "#0a0a0a",
        backgroundColor: "rgba(10,10,10,0.08)",
        fill: true,
        pointRadius: 0,
        borderWidth: 1.5,
        tension: 0.2,
      },
      {
        label: "Alert limit",
        data: samples.map(() => (lane?.max_delivery_wait_minutes ?? 240) / 60),
        borderColor: "#9a9a9a",
        borderDash: [4, 4],
        pointRadius: 0,
        borderWidth: 1,
      },
    ],
  };
  const byHour = lane?.history.stats.wait_by_hour ?? [];
  const hourChart = {
    labels: byHour.map((h) => `${String(h.hour).padStart(2, "0")}:00`),
    datasets: [
      {
        label: "Average wait (hours)",
        data: byHour.map((h) => (h.avg_wait_minutes === null ? null : h.avg_wait_minutes / 60)),
        backgroundColor: "#4a4a4a",
      },
    ],
  };
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { ticks: { maxTicksLimit: 8, color: "#6b6b6b", font: { size: 10 } }, grid: { display: false } },
      y: { beginAtZero: true, ticks: { color: "#6b6b6b", font: { size: 10 } } },
    },
  };

  const transactions = txData?.transactions ?? [];

  return (
    <article className="space-y-6">
      <AdminPageHeader
        title="DataMart Data"
        subtitle="Budget data bundles · live pricing · MTN delivery lane · wallet funding"
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="rounded-none p-3">
          <div className="flex items-center justify-between">
            <p className="text-2xl font-semibold">{settings?.enabled ? "On sale" : "Off"}</p>
            <Switch
              checked={!!settings?.enabled}
              disabled={!settings || saving}
              onCheckedChange={(next) => void handleToggleEnabled(next)}
              aria-label="Sell DataMart bundles"
            />
          </div>
          <p className="text-muted-foreground text-xs">
            {summary?.mtn_available
              ? "MTN bundles showing in the app"
              : `Not showing: ${UNAVAILABLE_TEXT[summary?.mtn_unavailable_reason ?? ""] ?? "—"}`}
          </p>
        </Card>
        <Card className="rounded-none p-3">
          <p className="text-2xl font-semibold">{ghs(summary?.balance_ghs)}</p>
          <p className="text-muted-foreground text-xs">
            Wallet{summary?.balance_error ? ` (${summary.balance_error})` : ""}
          </p>
        </Card>
        <Card className="rounded-none p-3">
          <p className="text-2xl font-semibold">{ghs(summary?.average_daily_spend_ghs)}</p>
          <p className="text-muted-foreground text-xs">Average daily spend (7 days)</p>
        </Card>
        <Card className="rounded-none p-3">
          <p className="text-2xl font-semibold">
            {summary?.suggested_top_up_ghs === null || summary?.suggested_top_up_ghs === undefined
              ? "—"
              : summary.suggested_top_up_ghs === 0
                ? "None"
                : ghs(summary.suggested_top_up_ghs)}
          </p>
          <p className="text-muted-foreground text-xs">Suggested top-up (3 days of cover)</p>
        </Card>
        <Card className="rounded-none p-3">
          <p className="text-2xl font-semibold">{hoursLabel(lane?.current?.expectedWaitMinutes)}</p>
          <p className="text-muted-foreground text-xs">
            MTN wait now · {LEVEL_TEXT[lane?.level ?? "unknown"]}
            {lane?.current?.fastLaneActive ? " · fast lane on" : ""}
          </p>
        </Card>
      </section>

      <Card className="rounded-none">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Pricing</CardTitle>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void refetchCatalog();
              void refetchSummary();
            }}
            disabled={loadingCatalog || loadingSummary}
          >
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loadingCatalog ? "animate-spin" : ""}`} />
            Refresh DataMart prices
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="dm-markup">Markup %</Label>
              <Input
                id="dm-markup"
                inputMode="decimal"
                value={draft?.markupPercent ?? ""}
                onChange={(e) => draft && setDraft({ ...draft, markupPercent: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dm-min-margin">Minimum profit per bundle (₵)</Label>
              <Input
                id="dm-min-margin"
                inputMode="decimal"
                value={draft?.minMarginGhs ?? ""}
                onChange={(e) => draft && setDraft({ ...draft, minMarginGhs: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dm-round">Round prices up to (₵)</Label>
              <Input
                id="dm-round"
                inputMode="decimal"
                value={draft?.roundToGhs ?? ""}
                onChange={(e) => draft && setDraft({ ...draft, roundToGhs: e.target.value })}
              />
            </div>
          </div>
          <p className="text-muted-foreground text-xs">
            Price = DataMart cost + markup, but at least cost + minimum profit, rounded up. The table previews
            your changes. Saving applies them at once to the app&apos;s bundle list and to every new order, on every
            server. Customers holding an old price are asked to refresh.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {(catalog?.networks ?? []).map((n) => (
              <Button
                key={n.network}
                size="sm"
                variant={network === n.network ? "default" : "outline"}
                onClick={() => setNetwork(n.network)}
              >
                {n.name} ({(catalog?.bundles ?? []).filter((b) => b.network === n.network).length})
              </Button>
            ))}
            {totals ? (
              <span className="text-muted-foreground ml-auto text-xs">
                Average profit on {catalog?.networks.find((n) => n.network === network)?.name}: {totals.avgPct}% of cost
              </span>
            ) : null}
          </div>

          {catalog?.promo ? (
            <div className="bg-muted/40 border p-3 text-sm">
              <span className="font-semibold">{catalog.promo.title} is on.</span>{" "}
              {catalog.promo.ends_at
                ? `Ends ${new Date(catalog.promo.ends_at).toLocaleString("en-GB", { timeZone: "Africa/Accra", dateStyle: "medium", timeStyle: "short" })}. `
                : ""}
              Promo bundles are cheaper automatically and the app labels them with the usual price. When the promo
              ends, prices and labels go back by themselves.
            </div>
          ) : null}

          {catalogError ? (
            <p className="text-sm">Couldn&apos;t load DataMart prices: {formatAdminMutationError(catalogError)}</p>
          ) : null}

          <div className="border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Bundle</TableHead>
                  <TableHead className="text-right">DataMart cost</TableHead>
                  <TableHead className="text-right">Cost / GB</TableHead>
                  <TableHead className="text-right">Seer price now</TableHead>
                  {pricingChanged ? <TableHead className="text-right">After save</TableHead> : null}
                  <TableHead className="text-right">Profit</TableHead>
                  <TableHead className="text-right">Profit %</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-muted-foreground text-sm">
                      {loadingCatalog ? "Loading DataMart prices…" : "No bundles for this network."}
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => (
                    <TableRow key={`${row.network}-${row.capacity_gb}`}>
                      <TableCell className="font-medium">
                        {row.label}
                        {row.promo_title ? (
                          <Badge variant="black" className="ml-2">
                            Promo
                          </Badge>
                        ) : null}
                        {row.regularPreview !== null ? (
                          <span className="text-muted-foreground ml-2 text-xs">usually {ghs(row.regularPreview)}</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{ghs(row.wholesale_ghs)}</TableCell>
                      <TableCell className="text-muted-foreground text-right tabular-nums">
                        {ghs(row.wholesale_per_gb)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{ghs(row.retail_ghs)}</TableCell>
                      {pricingChanged ? (
                        <TableCell className="text-right font-semibold tabular-nums">{ghs(row.preview)}</TableCell>
                      ) : null}
                      <TableCell className="text-right tabular-nums">{ghs(row.previewMargin)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {((row.previewMargin / row.wholesale_ghs) * 100).toFixed(1)}%
                      </TableCell>
                      <TableCell>{row.in_stock ? null : <Badge variant="gray">Out of stock</Badge>}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <Button onClick={() => void handleSave()} disabled={!draft || saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save pricing
          </Button>
        </CardContent>
      </Card>

      <Card className="rounded-none">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">MTN delivery lane</CardTitle>
          <div className="flex items-center gap-2">
            {[24, 48, 168].map((h) => (
              <Button key={h} size="sm" variant={hours === h ? "default" : "outline"} onClick={() => setHours(h)}>
                {h === 168 ? "7 days" : `${h} h`}
              </Button>
            ))}
            <Button size="sm" variant="outline" onClick={() => void handleSample()} disabled={sampling}>
              {sampling ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
              Check now
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <p className="text-lg font-semibold">{LEVEL_TEXT[lane?.level ?? "unknown"]}</p>
              <p className="text-muted-foreground text-xs">
                {lane?.level_since
                  ? `Since ${new Date(lane.level_since).toLocaleString("en-GB", { timeZone: "Africa/Accra" })}`
                  : `Checked every ${lane?.monitor_interval_minutes ?? 5} min`}
              </p>
            </div>
            <div>
              <p className="text-lg font-semibold">{hoursLabel(lane?.current?.lastDeliveryMinutes)}</p>
              <p className="text-muted-foreground text-xs">Last delivery took</p>
            </div>
            <div>
              <p className="text-lg font-semibold">
                {hoursLabel(lane?.history.stats.delivery_minutes_p50)} /{" "}
                {hoursLabel(lane?.history.stats.delivery_minutes_p90)}
              </p>
              <p className="text-muted-foreground text-xs">
                Typical / slow delivery ({lane?.history.stats.delivery_count ?? 0} deliveries seen)
              </p>
            </div>
            <div>
              <p className="text-lg font-semibold">
                {lane ? `${lane.history.stats.share_of_time.normal}%` : "—"}
              </p>
              <p className="text-muted-foreground text-xs">
                Time normal · slow {lane?.history.stats.share_of_time.slow ?? 0}% · stalled{" "}
                {lane?.history.stats.share_of_time.stalled ?? 0}%
              </p>
            </div>
          </div>

          <div className="bg-muted/40 border p-3">
            <p className="text-muted-foreground mb-1 text-[10px] font-semibold tracking-[0.06em] uppercase">
              What buyers see above MTN bundles
            </p>
            {lane?.notice ? (
              <>
                <p className="text-sm font-semibold">{lane.notice.title}</p>
                <p className="text-sm">{lane.notice.message}</p>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">Nothing. Deliveries are normal, or DataMart is off.</p>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <div className="h-56">
              {samples.length > 1 ? (
                <Line data={waitChart} options={chartOptions} />
              ) : (
                <p className="text-muted-foreground text-sm">
                  The monitor has no history yet. It records a reading every few minutes once core is deployed.
                </p>
              )}
            </div>
            <div className="h-56">
              {samples.length > 1 ? <Bar data={hourChart} options={chartOptions} /> : null}
            </div>
          </div>
          <p className="text-muted-foreground text-xs">
            Left: expected wait for a new order over time; the dashed line is the alert limit. Right: average wait by
            hour of day (Ghana time), to show when DataMart is usually fast.
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="rounded-none">
          <CardHeader>
            <CardTitle className="text-base">Wallet and delivery limits</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="dm-alert">Email me below (₵)</Label>
                <Input
                  id="dm-alert"
                  inputMode="decimal"
                  value={draft?.lowBalanceAlertGhs ?? ""}
                  onChange={(e) => draft && setDraft({ ...draft, lowBalanceAlertGhs: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="dm-min-wallet">Stop selling below (₵)</Label>
                <Input
                  id="dm-min-wallet"
                  inputMode="decimal"
                  value={draft?.minWalletBalanceGhs ?? ""}
                  onChange={(e) => draft && setDraft({ ...draft, minWalletBalanceGhs: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="dm-max-wait">Alert ops if wait over (hours)</Label>
                <Input
                  id="dm-max-wait"
                  inputMode="decimal"
                  value={draft?.maxDeliveryWaitHours ?? ""}
                  onChange={(e) => draft && setDraft({ ...draft, maxDeliveryWaitHours: e.target.value })}
                />
              </div>
            </div>
            <p className="text-muted-foreground text-xs">
              Under an hour&apos;s wait counts as normal. Above that, buyers see when their bundle should arrive and must
              accept the wait before buying. Bundles are never hidden for being slow; above this limit ops get an email.
            </p>
            <Button onClick={() => void handleSave()} disabled={!draft || saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save limits
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-none">
          <CardHeader>
            <CardTitle className="text-base">Funding the wallet</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>{summary?.funding_model.summary}</p>
            <ol className="text-muted-foreground list-decimal space-y-1 pl-5 text-xs">
              {(summary?.funding_model.steps ?? []).map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {catalog?.result_checkers?.length ? (
              <p className="text-muted-foreground pt-2 text-xs">
                Also sold from this wallet (not in the app yet):{" "}
                {catalog.result_checkers
                  .map((c) => `${c.name} result checker ${ghs(c.priceGhs)}${c.inStock ? "" : " (out of stock)"}`)
                  .join(" · ")}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-none">
        <CardHeader>
          <CardTitle className="text-base">Recent DataMart purchases</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Placed</TableHead>
                <TableHead>Bundle</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="text-right">Cost / price</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Expected / took</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground text-sm">
                    No DataMart purchases yet.
                  </TableCell>
                </TableRow>
              ) : (
                transactions.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="text-xs">
                      {new Date(tx.placed_at ?? tx.created_at).toLocaleString("en-GB", { timeZone: "Africa/Accra" })}
                    </TableCell>
                    <TableCell>
                      {tx.network} {tx.capacity_gb}GB
                    </TableCell>
                    <TableCell className="font-mono text-xs">{tx.recipient_phone}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {ghs(tx.wholesale_ghs)} / {ghs(tx.retail_ghs)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={tx.status === "delivered" ? "black" : tx.status === "failed" ? "mid" : "white"}>
                        {tx.status.replace("_", " ")}
                      </Badge>
                      {tx.error_message ? (
                        <p className="text-muted-foreground mt-1 max-w-56 truncate text-xs" title={tx.error_message}>
                          {tx.error_message}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {hoursLabel(tx.lane_wait_minutes)} / {hoursLabel(tx.delivery_minutes)}
                    </TableCell>
                    <TableCell className="text-right">
                      {tx.status !== "delivered" && tx.status !== "failed" ? (
                        <Button size="sm" variant="outline" onClick={() => void handleReconcile(tx.service_order_id)}>
                          Check now
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </article>
  );
}
