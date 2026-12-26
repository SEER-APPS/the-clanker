"use client";

import { useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  type HubtelPayoutVerify,
  useGetHubtelFeesQuery,
  useGetHubtelPayoutsQuery,
  useRefreshHubtelPayoutMutation,
  useSampleHubtelFeesMutation,
  useSendHubtelPayoutMutation,
  useVerifyHubtelPayoutRecipientMutation,
} from "@/store/admin-api";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatAdminMutationError } from "@/lib/admin-api-envelope";

const ghs = (amount: number | null | undefined, places = 2) =>
  amount === null || amount === undefined ? "—" : `₵${amount.toFixed(places)}`;
const percent = (value: number | null | undefined) =>
  value === null || value === undefined ? "—" : `${value.toFixed(2)}%`;

const CHANNEL_LABELS: Record<string, string> = {
  "mtn-gh": "MTN MoMo",
  "vodafone-gh": "Telecel Cash",
  "tigo-gh": "AirtelTigo Money",
  mobilemoney: "Mobile money",
  card: "Card",
  checkout: "Checkout (channel unknown)",
  receive_money: "Direct MoMo (channel unknown)",
  recurring: "Recurring debit",
  send_money: "Payout",
};

function channelLabel(channel: string | null): string {
  if (!channel) {
    return "—";
  }
  return CHANNEL_LABELS[channel] ?? channel;
}

function formatTime(iso: string | null): string {
  if (!iso) {
    return "—";
  }
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Africa/Accra",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusBadge(status: string): React.ReactElement {
  const variant = status === "success" ? "black" : status === "failed" ? "mid" : "white";
  return <Badge variant={variant}>{status}</Badge>;
}

export default function PayoutsAndFeesPage(): React.ReactElement {
  const [feeDays, setFeeDays] = useState(30);
  const { data: payoutsReport, isFetching: payoutsLoading, refetch: refetchPayouts } =
    useGetHubtelPayoutsQuery();
  const { data: fees, isFetching: feesLoading } = useGetHubtelFeesQuery({ days: feeDays });
  const [verifyRecipient, { isLoading: verifying }] = useVerifyHubtelPayoutRecipientMutation();
  const [sendPayout, { isLoading: sending }] = useSendHubtelPayoutMutation();
  const [refreshPayout] = useRefreshHubtelPayoutMutation();
  const [sampleFees, { isLoading: sampling }] = useSampleHubtelFeesMutation();

  const [phone, setPhone] = useState("");
  const [network, setNetwork] = useState("");
  const [amount, setAmount] = useState("1");
  const [description, setDescription] = useState("Seer test payout");
  const [checked, setChecked] = useState<HubtelPayoutVerify | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);

  const maxGhs = payoutsReport?.max_test_ghs ?? 20;
  const amountValue = Number.parseFloat(amount);
  const amountValid = Number.isFinite(amountValue) && amountValue >= 0.1 && amountValue <= maxGhs;

  function resetCheck(): void {
    setChecked(null);
    setConfirming(false);
  }

  async function handleVerify(): Promise<void> {
    try {
      const result = await verifyRecipient({ phone, ...(network ? { network } : {}) }).unwrap();
      setChecked(result);
      if (!network && result.network) {
        setNetwork(result.network);
      }
    } catch (error) {
      toast.error(formatAdminMutationError(error));
    }
  }

  async function handleSend(): Promise<void> {
    try {
      const result = await sendPayout({
        phone,
        ...(network ? { network } : {}),
        amount: Math.round(amountValue * 100) / 100,
        ...(checked?.name ? { recipient_name: checked.name } : {}),
        description,
      }).unwrap();
      toast.success(
        result.payout.status === "success"
          ? "Paid out."
          : "Sent. Hubtel usually confirms within 30 seconds; press refresh on the row.",
      );
      resetCheck();
    } catch (error) {
      toast.error(formatAdminMutationError(error));
      void refetchPayouts();
    }
  }

  async function handleRefresh(payoutId: string): Promise<void> {
    setRefreshingId(payoutId);
    try {
      const result = await refreshPayout(payoutId).unwrap();
      toast.success(`Payout is ${result.payout.status}.`);
    } catch (error) {
      toast.error(formatAdminMutationError(error));
    } finally {
      setRefreshingId(null);
    }
  }

  async function handleSample(): Promise<void> {
    try {
      const result = await sampleFees().unwrap();
      const parts = [
        `Checked ${result.checked} payment${result.checked === 1 ? "" : "s"}`,
        `${result.recorded} with a fee`,
      ];
      if (result.recurringCopied) {
        parts.push(`${result.recurringCopied} recurring copied`);
      }
      if (result.stoppedReason) {
        toast.warning(`${parts.join(", ")}. Stopped: ${result.stoppedReason}`);
      } else {
        toast.success(`${parts.join(", ")}.`);
      }
    } catch (error) {
      toast.error(formatAdminMutationError(error));
    }
  }

  const collectionGroups = fees?.groups.filter((group) => group.kind === "collection") ?? [];
  const payoutGroups = fees?.groups.filter((group) => group.kind === "payout") ?? [];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Payouts & Hubtel fees"
        subtitle="Send a test payout to a MoMo wallet, and see what Hubtel really keeps on money in and money out."
      />

      <Card>
        <CardHeader>
          <CardTitle>Send a test payout</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground text-sm">
            Money leaves the Hubtel disbursement account (balance{" "}
            <strong>{ghs(payoutsReport?.disbursement_balance_ghs)}</strong>). Hubtel adds its fee on
            top, so the account is debited a little more than the amount. Capped at {ghs(maxGhs)} per
            test.
            {payoutsReport && !payoutsReport.configured ? " Send Money is not configured on the server." : ""}
          </p>
          <div className="grid gap-4 md:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="po-phone">MoMo number</Label>
              <Input
                id="po-phone"
                value={phone}
                placeholder="e.g. 0548496120"
                onChange={(event) => {
                  setPhone(event.target.value);
                  resetCheck();
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="po-network">Network</Label>
              <select
                id="po-network"
                className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                value={network}
                onChange={(event) => {
                  setNetwork(event.target.value);
                  resetCheck();
                }}
              >
                <option value="">Auto-detect</option>
                <option value="mtn">MTN</option>
                <option value="telecel">Telecel</option>
                <option value="at">AirtelTigo</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="po-amount">Amount (GHS)</Label>
              <Input
                id="po-amount"
                inputMode="decimal"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  setConfirming(false);
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="po-description">Description</Label>
              <Input
                id="po-description"
                value={description}
                maxLength={80}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>
          </div>

          {checked ? (
            <div className="rounded-md border p-3 text-sm">
              <div>
                Wallet name: <strong>{checked.name ?? "not returned"}</strong>
              </div>
              <div className="text-muted-foreground">
                {checked.momo_registered
                  ? "Registered for mobile money."
                  : checked.momo_ip_not_whitelisted
                    ? "Couldn't check MoMo registration (server IP not whitelisted for that check)."
                    : "Hubtel didn't confirm a MoMo wallet on this number."}
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => void handleVerify()} disabled={verifying || phone.trim().length < 9}>
              {verifying ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Check number
            </Button>
            {!confirming ? (
              <Button onClick={() => setConfirming(true)} disabled={!checked || !amountValid}>
                Send {amountValid ? ghs(amountValue) : ""}
              </Button>
            ) : (
              <>
                <Button onClick={() => void handleSend()} disabled={sending}>
                  {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Yes, send {ghs(amountValue)} to {phone}
                </Button>
                <Button variant="outline" onClick={() => setConfirming(false)} disabled={sending}>
                  Cancel
                </Button>
              </>
            )}
            {!amountValid && amount !== "" ? (
              <span className="text-muted-foreground text-sm">Enter ₵0.10 to {ghs(maxGhs)}.</span>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Payouts</CardTitle>
          <Button size="sm" variant="outline" onClick={() => void refetchPayouts()} disabled={payoutsLoading}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Reload
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Hubtel fee</TableHead>
                <TableHead>Debited</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(payoutsReport?.payouts ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground text-center">
                    No payouts yet.
                  </TableCell>
                </TableRow>
              ) : null}
              {(payoutsReport?.payouts ?? []).map((payout) => (
                <TableRow key={payout.id}>
                  <TableCell>{formatTime(payout.created_at)}</TableCell>
                  <TableCell>
                    <div>{payout.recipient_name ?? payout.recipient_msisdn}</div>
                    <div className="text-muted-foreground text-xs">
                      {payout.recipient_msisdn} · {channelLabel(payout.channel)}
                    </div>
                  </TableCell>
                  <TableCell>{ghs(payout.amount)}</TableCell>
                  <TableCell>
                    {ghs(payout.charges, 3)}
                    {payout.fee_percent !== null ? (
                      <span className="text-muted-foreground"> ({percent(payout.fee_percent)})</span>
                    ) : null}
                  </TableCell>
                  <TableCell>{ghs(payout.amount_debited, 3)}</TableCell>
                  <TableCell>
                    {statusBadge(payout.status)}
                    {payout.message ? (
                      <div className="text-muted-foreground mt-1 max-w-xs text-xs">{payout.message}</div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleRefresh(payout.id)}
                      disabled={refreshingId === payout.id}
                    >
                      {refreshingId === payout.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Check status"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Hubtel fees</CardTitle>
          <div className="flex items-center gap-2">
            <select
              className="border-input bg-background h-9 rounded-md border px-3 text-sm"
              value={feeDays}
              onChange={(event) => setFeeDays(Number(event.target.value))}
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
            <Button size="sm" variant="outline" onClick={() => void handleSample()} disabled={sampling}>
              {sampling ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Fetch fees now
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground text-sm">
            Every 30 minutes Seer asks Hubtel for the fee on recent paid orders (checkout callbacks don&apos;t
            include it). Direct MoMo payments, recurring debits and payouts record their fee as they arrive.
            {fees && fees.withoutFee > 0
              ? ` ${fees.withoutFee} payment${fees.withoutFee === 1 ? "" : "s"} came back without a fee.`
              : ""}
          </p>
          {[
            { title: "Money in (collections)", groups: collectionGroups },
            { title: "Money out (payouts)", groups: payoutGroups },
          ].map((section) => (
            <div key={section.title} className="space-y-2">
              <h3 className="text-sm font-medium">{section.title}</h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Channel</TableHead>
                    <TableHead>Payments</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Total fees</TableHead>
                    <TableHead>Real rate</TableHead>
                    <TableHead>Range</TableHead>
                    <TableHead>Fee per payment</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {section.groups.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-muted-foreground text-center">
                        {feesLoading ? "Loading…" : "No fees recorded yet."}
                      </TableCell>
                    </TableRow>
                  ) : null}
                  {section.groups.map((group) => (
                    <TableRow key={`${group.kind}-${group.channel}`}>
                      <TableCell>{channelLabel(group.channel)}</TableCell>
                      <TableCell>{group.count}</TableCell>
                      <TableCell>{ghs(group.totalAmount)}</TableCell>
                      <TableCell>{ghs(group.totalCharges, 3)}</TableCell>
                      <TableCell>
                        <strong>{percent(group.effectivePercent)}</strong>
                      </TableCell>
                      <TableCell>
                        {percent(group.minPercent)} – {percent(group.maxPercent)}
                      </TableCell>
                      <TableCell>
                        {ghs(group.minCharge, 3)} – {ghs(group.maxCharge, 3)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ))}

          <div className="space-y-2">
            <h3 className="text-sm font-medium">Latest fees</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Channel</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Fee</TableHead>
                  <TableHead>Rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(fees?.recent ?? []).slice(0, 20).map((row) => (
                  <TableRow key={row.clientReference}>
                    <TableCell>{formatTime(row.occurredAt)}</TableCell>
                    <TableCell>{row.kind === "payout" ? "Payout" : "Collection"}</TableCell>
                    <TableCell>{channelLabel(row.channel ?? row.source)}</TableCell>
                    <TableCell>{ghs(row.amount)}</TableCell>
                    <TableCell>{ghs(row.charges, 3)}</TableCell>
                    <TableCell>{percent(row.percent)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
