import { createApi } from "@reduxjs/toolkit/query/react";
import type { AdminMe, DashboardPayload, Paginated } from "@/types/admin";
import { adminTransformResponse } from "@/lib/admin-api-envelope";
import { adminJsonBaseQuery } from "@/store/admin-base-query";

/** GET /admin/v1/services/recurring/funding — recurring deliveries waiting on the Hubtel float. */
export type RecurringFunding = {
  wait_window_hours: number;
  awaiting_count: number;
  awaiting_ghs: number;
  awaiting_oldest_since: string | null;
  forecast_24h_count: number;
  forecast_24h_ghs: number;
  disbursement_ghs: number | null;
  collection_ghs: number | null;
  shortfall_ghs: number;
  items: Array<{
    charge_id: string;
    subscription_uuid: string;
    product: string;
    recipient: string;
    order_uuid: string | null;
    amount_ghs: number | null;
    awaiting_funds_since: string | null;
    next_funds_retry_at: string | null;
    funds_retry_count: number;
  }>;
};

export type DataMartSettings = {
  enabled: boolean;
  markupPercent: number;
  minMarginGhs: number;
  roundToGhs: number;
  minWalletBalanceGhs: number;
  lowBalanceAlertGhs: number;
  maxDeliveryWaitMinutes: number;
  fundingNotes: string | null;
  updatedAt: string;
};

export type DataMartLane = {
  lane: "fast" | "standard";
  fastLaneActive: boolean;
  expressActive: boolean;
  standardWaitMinutes: number | null;
  lastDeliveryMinutes: number | null;
  minutesSinceLastDelivery: number | null;
  expectedWaitMinutes: number | null;
};

/** GET /admin/v1/services/hubtel/payouts */
export type HubtelPayoutRow = {
  id: string;
  client_reference: string;
  recipient_msisdn: string;
  recipient_name: string | null;
  channel: string;
  amount: number;
  charges: number | null;
  fee_percent: number | null;
  amount_debited: number | null;
  description: string;
  status: "pending" | "success" | "failed";
  response_code: string | null;
  message: string | null;
  hubtel_transaction_id: string | null;
  external_transaction_id: string | null;
  requested_by_name: string | null;
  created_at: string;
  settled_at: string | null;
};

export type HubtelPayoutsReport = {
  configured: boolean;
  max_test_ghs: number;
  disbursement_balance_ghs: number | null;
  payouts: HubtelPayoutRow[];
};

export type HubtelPayoutVerify = {
  success: boolean;
  phone: string;
  network: string | null;
  name?: string | null;
  momo_registered: boolean;
  momo_ip_not_whitelisted: boolean;
};

/** GET /admin/v1/services/hubtel/fees */
export type HubtelFeeGroup = {
  kind: "collection" | "payout";
  channel: string;
  count: number;
  totalAmount: number;
  totalCharges: number;
  effectivePercent: number | null;
  minPercent: number | null;
  maxPercent: number | null;
  minCharge: number | null;
  maxCharge: number | null;
};

export type HubtelFeeSummary = {
  days: number;
  groups: HubtelFeeGroup[];
  withoutFee: number;
  recent: Array<{
    kind: string;
    source: string;
    clientReference: string;
    channel: string | null;
    amount: number;
    charges: number | null;
    percent: number | null;
    occurredAt: string;
  }>;
};

export type HubtelFeeSampleResult = {
  checked: number;
  recorded: number;
  withoutFee: number;
  recurringCopied: number;
  stoppedReason: string | null;
};

/** GET /admin/v1/services/datamart/summary */
export type DataMartSummary = {
  configured: boolean;
  settings: DataMartSettings;
  balance_ghs: number | null;
  balance_error: string | null;
  mtn_available: boolean;
  mtn_unavailable_reason: string | null;
  lane: DataMartLane | null;
  average_daily_spend_ghs: number;
  suggested_top_up_ghs: number | null;
  transactions_by_status: Record<string, number>;
  funding_model: { summary: string; steps: string[] };
};

export type DataMartCatalogBundle = {
  network: "YELLO" | "TELECEL" | "AT_PREMIUM";
  capacity_gb: number;
  label: string;
  in_stock: boolean;
  wholesale_ghs: number;
  wholesale_per_gb: number;
  retail_ghs: number;
  margin_ghs: number;
  margin_percent: number;
  /** Set while DataMart runs a promo on this bundle. */
  promo_title: string | null;
  /** DataMart's usual cost for this bundle outside the promo. */
  regular_wholesale_ghs: number | null;
};

/** GET /admin/v1/services/datamart/catalog */
export type DataMartCatalog = {
  settings: DataMartSettings;
  networks: Array<{ network: string; name: string; seer_telco: string }>;
  bundles: DataMartCatalogBundle[];
  result_checkers: Array<{ name: string; description: string; priceGhs: number; inStock: boolean; stockCount: number | null }> | null;
  promo: { title: string; ends_at: string | null } | null;
  fetched_at: string;
};

export type DataMartLaneNotice = {
  level: "slow" | "stalled";
  title: string;
  message: string;
  expectedWaitMinutes: number;
  etaAt: string;
  etaTime: string;
};

/** GET /admin/v1/services/datamart/lane */
export type DataMartLaneReport = {
  current: DataMartLane | null;
  level: "normal" | "slow" | "stalled" | "unknown";
  level_since: string | null;
  notice: DataMartLaneNotice | null;
  max_delivery_wait_minutes: number;
  monitor_interval_minutes: number;
  history: {
    hours: number;
    samples: Array<{ at: string; level: string; expected_wait_minutes: number | null; fast_lane_active: boolean }>;
    deliveries: Array<{ tracking_id: number; placed_at: string; delivered_at: string; minutes: number }>;
    stats: {
      delivery_minutes_p50: number | null;
      delivery_minutes_p90: number | null;
      delivery_count: number;
      share_of_time: { normal: number; slow: number; stalled: number; unknown: number };
      wait_by_hour: Array<{ hour: number; avg_wait_minutes: number | null; samples: number }>;
    };
  };
};

export type DataMartTransactionRow = {
  id: number;
  reference: string;
  service_order_id: string;
  network: string;
  recipient_phone: string;
  capacity_gb: number;
  wholesale_ghs: number | null;
  retail_ghs: number | null;
  status: string;
  provider_status: string | null;
  lane_wait_minutes: number | null;
  error_message: string | null;
  placed_at: string | null;
  completed_at: string | null;
  delivery_minutes: number | null;
  created_at: string;
};

type FeatureToggleAuditActor = {
  adminId: string;
  adminName: string;
  adminEmail: string;
};

type FeatureToggleState = {
  enabled: boolean;
  updatedAt: string | null;
  updatedBy: FeatureToggleAuditActor | null;
};

export const adminApi = createApi({
  reducerPath: "adminApi",
  baseQuery: adminJsonBaseQuery,
  tagTypes: [
    "Me",
    "Dashboard",
    "Users",
    "ThreatAlerts",
    "Support",
    "Notifications",
    "SchoolFees",
    "Tickets",
    "Passport",
    "Permit",
    "Hubtel",
    "Hubnet",
    "DataMart",
    "HubtelPayouts",
    "Settings",
    "Staff",
    "Balances",
    "Features",
    "ServiceOrders",
    "Recurring",
  ],
  endpoints: (builder) => ({
    getMe: builder.query<
      { admin: AdminMe; session_expires_at?: string | null },
      void
    >({
      query: () => "/auth/me",
      providesTags: ["Me"],
    }),
    getDashboard: builder.query<DashboardPayload, void>({
      query: () => "/dashboard",
      providesTags: ["Dashboard"],
    }),
    getUsers: builder.query<
      Paginated<Record<string, unknown>>,
      { page?: number; search?: string; status?: string }
    >({
      query: (params) => ({ url: "/users", params }),
      providesTags: ["Users"],
    }),
    getUser: builder.query<{ user: Record<string, unknown> }, string>({
      query: (uuid) => `/users/uuid/${uuid}`,
      providesTags: (_r, _e, uuid) => [{ type: "Users", id: uuid }],
    }),
    blockUser: builder.mutation<void, string>({
      query: (uuid) => ({ url: `/users/uuid/${uuid}/block`, method: "POST" }),
      invalidatesTags: ["Users", "Dashboard"],
    }),
    unblockUser: builder.mutation<void, string>({
      query: (uuid) => ({ url: `/users/uuid/${uuid}/unblock`, method: "POST" }),
      invalidatesTags: ["Users", "Dashboard"],
    }),
    deleteUser: builder.mutation<void, string>({
      query: (uuid) => ({ url: `/users/uuid/${uuid}`, method: "DELETE" }),
      invalidatesTags: ["Users", "Dashboard"],
    }),
    getThreatAlerts: builder.query<
      Paginated<Record<string, unknown>> & { filters?: Record<string, unknown> },
      { page?: number; status?: string; type?: string; search?: string }
    >({
      query: (params) => ({ url: "/threat-alerts", params }),
      providesTags: ["ThreatAlerts"],
    }),
    getThreatAlert: builder.query<{ alert: Record<string, unknown> }, string>({
      query: (id) => `/threat-alerts/${encodeURIComponent(id)}`,
      providesTags: (_r, _e, id) => [{ type: "ThreatAlerts", id }],
    }),
    getSupportConversations: builder.query<
      Paginated<Record<string, unknown>>,
      { page?: number }
    >({
      query: (params) => ({ url: "/support/conversations", params }),
      providesTags: ["Support"],
    }),
    getSupportMessages: builder.query<
      { conversation_uuid: string; customer: Record<string, unknown> | null; messages: Record<string, unknown>[] },
      { uuid: string; before?: string }
    >({
      query: ({ uuid, before }) => ({
        url: `/support/conversations/${uuid}/messages`,
        params: before ? { before } : undefined,
      }),
      providesTags: (_r, _e, arg) => [{ type: "Support", id: arg.uuid }],
    }),
    sendSupportReply: builder.mutation<
      { data: Record<string, unknown> },
      { uuid: string; content: string }
    >({
      query: ({ uuid, content }) => ({
        url: `/support/conversations/${uuid}/messages`,
        method: "POST",
        body: { content },
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "Support", id: arg.uuid },
        "Support",
        "Dashboard",
      ],
    }),
    getNotifications: builder.query<
      Paginated<Record<string, unknown>> & { filters?: Record<string, unknown> },
      { page?: number; status?: string; event_type?: string; search?: string }
    >({
      query: (params) => ({ url: "/notifications", params }),
      transformResponse: (raw: unknown) =>
        adminTransformResponse<
          Paginated<Record<string, unknown>> & { filters?: Record<string, unknown> }
        >(raw),
      providesTags: ["Notifications"],
    }),
    getNotificationsStatus: builder.query<
      { fcm_configured: boolean; project_id: string | null },
      void
    >({
      query: () => "/notifications/status",
      transformResponse: (raw: unknown) =>
        adminTransformResponse<{ fcm_configured: boolean; project_id: string | null }>(raw),
    }),
    sendAdminNotification: builder.mutation<
      { success?: boolean; data?: Record<string, unknown>; message?: string },
      Record<string, unknown>
    >({
      query: (body) => ({ url: "/notifications/send", method: "POST", body }),
      invalidatesTags: ["Notifications", "Dashboard"],
    }),
    getReloadlyAirtime: builder.query<Record<string, unknown>, { page?: number }>({
      query: (params) => ({ url: "/services/reloadly/airtime", params }),
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
    }),
    getReloadlyPrepaid: builder.query<Record<string, unknown>, { page?: number }>({
      query: (params) => ({ url: "/services/reloadly/prepaid", params }),
    }),
    getReloadlyOperators: builder.query<
      { countryIso: string; operators: unknown; mappings: unknown },
      { countryIso?: string }
    >({
      query: (params) => ({ url: "/services/reloadly/operators", params }),
      transformResponse: (raw: unknown) =>
        adminTransformResponse<{ countryIso: string; operators: unknown; mappings: unknown }>(raw),
    }),
    saveOperatorMappings: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({
        url: "/services/reloadly/operator-mappings",
        method: "POST",
        body,
      }),
    }),
    getServiceTestsMeta: builder.query<Record<string, unknown>, void>({
      query: () => "/services/tests/meta",
    }),
    postServiceTestAirtime: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/tests/airtime", method: "POST", body }),
    }),
    postServiceTestBundles: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/tests/bundles", method: "POST", body }),
    }),
    postServiceTestDataTopup: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/tests/data-topup", method: "POST", body }),
    }),
    getAnalytics: builder.query<Record<string, unknown>, void>({
      query: () => "/services/analytics",
    }),
    getAnalyticsLogs: builder.query<Record<string, unknown>, { page?: number }>({
      query: (params) => ({ url: "/services/analytics/logs", params }),
    }),
    getAnalyticsFailures: builder.query<
      Record<string, unknown>,
      { page?: number; product?: string; search?: string; per_page?: number }
    >({
      query: (params) => ({ url: "/services/analytics/failures", params }),
    }),
    getSchoolFees: builder.query<Paginated<Record<string, unknown>>, { page?: number }>({
      query: (params) => ({ url: "/services/school-fees", params }),
      providesTags: ["SchoolFees"],
    }),
    getSchoolFee: builder.query<{ request: Record<string, unknown> }, number>({
      query: (id) => `/services/school-fees/${id}`,
      providesTags: (_r, _e, id) => [{ type: "SchoolFees", id }],
    }),
    updateSchoolFeeStatus: builder.mutation<unknown, { id: number; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `/services/school-fees/${id}/status`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["SchoolFees"],
    }),
    getTickets: builder.query<Paginated<Record<string, unknown>>, { page?: number }>({
      query: (params) => ({ url: "/services/tickets", params }),
      providesTags: ["Tickets"],
    }),
    getTicket: builder.query<{ booking: Record<string, unknown> }, number>({
      query: (id) => `/services/tickets/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Tickets", id }],
    }),
    updateTicketStatus: builder.mutation<unknown, { id: number; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `/services/tickets/${id}/status`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Tickets"],
    }),
    getPassportApps: builder.query<Paginated<Record<string, unknown>>, { page?: number }>({
      query: (params) => ({ url: "/services/passport", params }),
      providesTags: ["Passport"],
    }),
    getPassportApp: builder.query<{ application: Record<string, unknown> }, number>({
      query: (id) => `/services/passport/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Passport", id }],
    }),
    updatePassportStatus: builder.mutation<unknown, { id: number; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `/services/passport/${id}/status`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Passport"],
    }),
    getPermitApps: builder.query<Paginated<Record<string, unknown>>, { page?: number }>({
      query: (params) => ({ url: "/services/permit", params }),
      providesTags: ["Permit"],
    }),
    getPermitApp: builder.query<{ application: Record<string, unknown> }, number>({
      query: (id) => `/services/permit/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Permit", id }],
    }),
    updatePermitStatus: builder.mutation<unknown, { id: number; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `/services/permit/${id}/status`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Permit"],
    }),
    getDataCatalogue: builder.query<Record<string, unknown>, void>({
      query: () => "/services/data-catalogue",
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
    }),
    postDataCatalogueFetch: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/data-catalogue/fetch", method: "POST", body }),
    }),
    postDataCatalogueFind: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/data-catalogue/find", method: "POST", body }),
    }),
    getBalances: builder.query<Record<string, unknown>, void>({
      query: () => "/services/balances",
      providesTags: ["Balances"],
    }),
    getServiceOrderFailures: builder.query<
      {
        orders: Paginated<Record<string, unknown>>;
        filters?: Record<string, string>;
      },
      { page?: number; per_page?: number; product?: string; status?: string; search?: string }
    >({
      query: (params) => ({ url: "/services/orders/failures", params }),
      providesTags: ["ServiceOrders"],
    }),
    redeliverServiceOrder: builder.mutation<
      {
        message?: string;
        order_uuid?: string;
        status?: string;
        error_message?: string | null;
      },
      { uuid: string; delivery_phone?: string }
    >({
      query: ({ uuid, delivery_phone }) => ({
        url: `/services/orders/${encodeURIComponent(uuid)}/redeliver`,
        method: "POST",
        body: delivery_phone ? { delivery_phone } : {},
      }),
      invalidatesTags: ["ServiceOrders", "Balances", "Dashboard"],
    }),
    getHubtelBalance: builder.query<Record<string, unknown>, void>({
      query: () => "/services/balances/hubtel",
      providesTags: ["Balances"],
    }),
    postHubtelDisbursementTopUp: builder.mutation<
      Record<string, unknown>,
      { amount_ghs: number; description?: string }
    >({
      query: (body) => ({
        url: "/services/balances/hubtel/top-up",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Balances"],
    }),
    getReloadlyBalance: builder.query<Record<string, unknown>, void>({
      query: () => "/services/balances/reloadly",
      providesTags: ["Balances"],
    }),
    postVerifyNumber: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({
        url: "/services/balances/verify-number",
        method: "POST",
        body,
      }),
    }),
    getHubtelSummary: builder.query<Record<string, unknown>, void>({
      query: () => "/services/hubtel/summary",
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
      providesTags: ["Hubtel"],
    }),
    getHubtelTransactions: builder.query<
      Record<string, unknown>,
      Record<string, string | boolean | number | undefined>
    >({
      query: (params) => ({ url: "/services/hubtel/transactions", params }),
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
      providesTags: ["Hubtel"],
    }),
    getHubtelTransaction: builder.query<Record<string, unknown>, string | number>({
      query: (id) => {
        const raw = String(id);
        const isNumericId = /^\d+$/.test(raw);
        return isNumericId
          ? `/services/hubtel/transactions/${raw}`
          : `/services/hubtel/transactions/uuid/${encodeURIComponent(raw)}`;
      },
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
      providesTags: (_r, _e, id) => [{ type: "Hubtel", id: String(id) }],
    }),
    deleteHubtelTransaction: builder.mutation<unknown, string | number>({
      query: (id) => {
        const raw = String(id);
        const isNumericId = /^\d+$/.test(raw);
        return isNumericId
          ? { url: `/services/hubtel/transactions/${raw}`, method: "DELETE" }
          : {
              url: `/services/hubtel/transactions/uuid/${encodeURIComponent(raw)}`,
              method: "DELETE",
            };
      },
      invalidatesTags: ["Hubtel"],
    }),
    archiveHubtelTransaction: builder.mutation<unknown, string | number>({
      query: (id) => {
        const raw = String(id);
        const isNumericId = /^\d+$/.test(raw);
        return isNumericId
          ? {
              url: `/services/hubtel/transactions/${raw}/archive`,
              method: "POST",
            }
          : {
              url: `/services/hubtel/transactions/uuid/${encodeURIComponent(raw)}/archive`,
              method: "POST",
            };
      },
      invalidatesTags: ["Hubtel"],
    }),
    refreshHubtelTransaction: builder.mutation<unknown, string | number>({
      query: (id) => {
        const raw = String(id);
        const isNumericId = /^\d+$/.test(raw);
        return isNumericId
          ? {
              url: `/services/hubtel/transactions/${raw}/refresh-status`,
              method: "POST",
            }
          : {
              url: `/services/hubtel/transactions/uuid/${encodeURIComponent(raw)}/refresh-status`,
              method: "POST",
            };
      },
      invalidatesTags: ["Hubtel"],
    }),
    retryHubtelCommission: builder.mutation<Record<string, unknown>, string>({
      query: (uuid) => ({
        url: `/services/hubtel/transactions/uuid/${encodeURIComponent(uuid)}/retry-commission`,
        method: "POST",
      }),
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
      invalidatesTags: ["Hubtel"],
    }),
    hubtelBatchDelete: builder.mutation<unknown, { ids: number[] }>({
      query: (body) => ({
        url: "/services/hubtel/transactions/batch-delete",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Hubtel"],
    }),
    hubtelBatchArchive: builder.mutation<unknown, { ids: number[] }>({
      query: (body) => ({
        url: "/services/hubtel/transactions/batch-archive",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Hubtel"],
    }),
    hubtelBatchRefreshStatus: builder.mutation<unknown, { ids: number[] }>({
      query: (body) => ({
        url: "/services/hubtel/transactions/batch-refresh-status",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Hubtel"],
    }),
    hubtelTestSms: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubtel/tests/sms", method: "POST", body }),
    }),
    hubtelTestSmsBatch: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubtel/tests/sms-batch", method: "POST", body }),
    }),
    hubtelTestAirtime: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubtel/tests/airtime", method: "POST", body }),
    }),
    hubtelLabConfig: builder.query<
      { prefetch_phone: string | null; hubtel_configured: boolean },
      void
    >({
      query: () => "/services/hubtel/lab-config",
    }),
    hubtelQueryBundles: builder.mutation<
      {
        destination: string;
        network: string;
        bundles: Array<{
          bundleId: string;
          displayName: string;
          amountGhs: number;
          listKey: string;
        }>;
        bundle_count: number;
      },
      { destination?: string; network: string }
    >({
      query: (body) => ({ url: "/services/hubtel/query/bundles", method: "POST", body }),
    }),
    hubtelTestDataBundle: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubtel/tests/data-bundle", method: "POST", body }),
    }),
    hubtelQueryUtility: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubtel/query/utility", method: "POST", body }),
    }),
    hubtelTestUtility: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubtel/tests/utility", method: "POST", body }),
    }),
    hubtelTestTv: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubtel/tests/tv", method: "POST", body }),
    }),
    hubtelTestCheckout: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubtel/tests/checkout", method: "POST", body }),
    }),
    hubtelStatusCheck: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubtel/status-check", method: "POST", body }),
    }),
    hubtelRefund: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubtel/refund", method: "POST", body }),
    }),
    hubtelSyncPending: builder.mutation<unknown, void>({
      query: () => ({ url: "/services/hubtel/sync-pending", method: "POST" }),
    }),
    getRecurringSubscriptions: builder.query<
      Record<string, unknown>,
      Record<string, string | boolean | number | undefined>
    >({
      query: (params) => ({ url: "/services/recurring", params }),
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
      providesTags: ["Recurring"],
    }),
    getRecurringFunding: builder.query<RecurringFunding, void>({
      query: () => "/services/recurring/funding",
      transformResponse: (raw: unknown) => adminTransformResponse<RecurringFunding>(raw),
      providesTags: ["Recurring"],
    }),
    getRecurringSubscription: builder.query<Record<string, unknown>, string>({
      query: (uuid) => `/services/recurring/${encodeURIComponent(uuid)}`,
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
      providesTags: (_r, _e, uuid) => [{ type: "Recurring", id: uuid }],
    }),
    getHubnetSummary: builder.query<Record<string, unknown>, void>({
      query: () => "/services/hubnet/summary",
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
      providesTags: ["Hubnet"],
    }),
    getHubnetSkus: builder.query<Record<string, unknown>, void>({
      query: () => "/services/hubnet/skus",
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
      providesTags: ["Hubnet"],
    }),
    getHubnetOffers: builder.query<Record<string, unknown>, { network?: string } | void>({
      query: (params) => ({
        url: "/services/hubnet/offers",
        params: params?.network ? { network: params.network } : undefined,
      }),
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
      providesTags: ["Hubnet"],
    }),
    updateHubnetSettings: builder.mutation<
      unknown,
      { markup_percent?: number; enabled?: boolean; funding_notes?: string | null }
    >({
      query: (body) => ({ url: "/services/hubnet/settings", method: "PUT", body }),
      invalidatesTags: ["Hubnet"],
    }),
    createHubnetSku: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubnet/skus", method: "POST", body }),
      invalidatesTags: ["Hubnet"],
    }),
    updateHubnetSku: builder.mutation<unknown, { id: number; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({ url: `/services/hubnet/skus/${id}`, method: "PUT", body }),
      invalidatesTags: ["Hubnet"],
    }),
    deleteHubnetSku: builder.mutation<unknown, number>({
      query: (id) => ({ url: `/services/hubnet/skus/${id}`, method: "DELETE" }),
      invalidatesTags: ["Hubnet"],
    }),
    hubnetTestDeliver: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/hubnet/tests/deliver", method: "POST", body }),
      invalidatesTags: ["Hubnet"],
    }),
    hubnetStatusCheck: builder.mutation<unknown, { reference: string }>({
      query: (body) => ({ url: "/services/hubnet/tests/status-check", method: "POST", body }),
      invalidatesTags: ["Hubnet"],
    }),
    getHubnetTransactions: builder.query<
      Record<string, unknown>,
      { page?: number; per_page?: number; is_test?: string }
    >({
      query: (params) => ({ url: "/services/hubnet/transactions", params }),
      transformResponse: (raw: unknown) => adminTransformResponse<Record<string, unknown>>(raw),
      providesTags: ["Hubnet"],
    }),
    getHubtelPayouts: builder.query<HubtelPayoutsReport, void>({
      query: () => "/services/hubtel/payouts",
      transformResponse: (raw: unknown) => adminTransformResponse<HubtelPayoutsReport>(raw),
      providesTags: ["HubtelPayouts"],
    }),
    verifyHubtelPayoutRecipient: builder.mutation<HubtelPayoutVerify, { phone: string; network?: string }>({
      query: (body) => ({ url: "/services/hubtel/payouts/verify", method: "POST", body }),
      transformResponse: (raw: unknown) => adminTransformResponse<HubtelPayoutVerify>(raw),
    }),
    sendHubtelPayout: builder.mutation<
      { payout: HubtelPayoutRow },
      { phone: string; network?: string; amount: number; recipient_name?: string; description?: string }
    >({
      query: (body) => ({ url: "/services/hubtel/payouts", method: "POST", body }),
      transformResponse: (raw: unknown) => adminTransformResponse<{ payout: HubtelPayoutRow }>(raw),
      invalidatesTags: ["HubtelPayouts"],
    }),
    refreshHubtelPayout: builder.mutation<{ payout: HubtelPayoutRow }, string>({
      query: (payoutId) => ({
        url: `/services/hubtel/payouts/${encodeURIComponent(payoutId)}/refresh`,
        method: "POST",
        body: {},
      }),
      transformResponse: (raw: unknown) => adminTransformResponse<{ payout: HubtelPayoutRow }>(raw),
      invalidatesTags: ["HubtelPayouts"],
    }),
    getHubtelFees: builder.query<HubtelFeeSummary, { days?: number } | void>({
      query: (params) => ({ url: "/services/hubtel/fees", params: params ?? {} }),
      transformResponse: (raw: unknown) => adminTransformResponse<HubtelFeeSummary>(raw),
      providesTags: ["HubtelPayouts"],
    }),
    sampleHubtelFees: builder.mutation<HubtelFeeSampleResult, void>({
      query: () => ({ url: "/services/hubtel/fees/sample", method: "POST", body: {} }),
      transformResponse: (raw: unknown) => adminTransformResponse<HubtelFeeSampleResult>(raw),
      invalidatesTags: ["HubtelPayouts"],
    }),
    getDataMartSummary: builder.query<DataMartSummary, void>({
      query: () => "/services/datamart/summary",
      transformResponse: (raw: unknown) => adminTransformResponse<DataMartSummary>(raw),
      providesTags: ["DataMart"],
    }),
    getDataMartCatalog: builder.query<DataMartCatalog, void>({
      query: () => "/services/datamart/catalog",
      transformResponse: (raw: unknown) => adminTransformResponse<DataMartCatalog>(raw),
      providesTags: ["DataMart"],
    }),
    getDataMartLane: builder.query<DataMartLaneReport, { hours?: number } | void>({
      query: (params) => ({ url: "/services/datamart/lane", params: params ?? {} }),
      transformResponse: (raw: unknown) => adminTransformResponse<DataMartLaneReport>(raw),
      providesTags: ["DataMart"],
    }),
    getDataMartTransactions: builder.query<
      { total: number; transactions: DataMartTransactionRow[] },
      { page?: number; per_page?: number; status?: string } | void
    >({
      query: (params) => ({ url: "/services/datamart/transactions", params: params ?? {} }),
      transformResponse: (raw: unknown) =>
        adminTransformResponse<{ total: number; transactions: DataMartTransactionRow[] }>(raw),
      providesTags: ["DataMart"],
    }),
    updateDataMartSettings: builder.mutation<{ settings: DataMartSettings }, Record<string, unknown>>({
      query: (body) => ({ url: "/services/datamart/settings", method: "PATCH", body }),
      transformResponse: (raw: unknown) => adminTransformResponse<{ settings: DataMartSettings }>(raw),
      invalidatesTags: ["DataMart"],
    }),
    sampleDataMartLane: builder.mutation<unknown, void>({
      query: () => ({ url: "/services/datamart/lane/sample", method: "POST", body: {} }),
      invalidatesTags: ["DataMart"],
    }),
    reconcileDataMartOrder: builder.mutation<unknown, string>({
      query: (orderId) => ({
        url: `/services/datamart/orders/${encodeURIComponent(orderId)}/reconcile`,
        method: "POST",
        body: {},
      }),
      invalidatesTags: ["DataMart"],
    }),
    serviceOrderVerify: builder.mutation<unknown, { phone: string; network?: string | null }>({
      query: (body) => ({ url: "/services/order/verify", method: "POST", body }),
    }),
    serviceOrderCreate: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/order", method: "POST", body }),
    }),
    serviceOrderPayDirect: builder.mutation<unknown, Record<string, unknown>>({
      query: (body) => ({ url: "/services/order/pay-direct", method: "POST", body }),
    }),
    serviceOrderStatus: builder.query<unknown, { uuid: string }>({
      query: ({ uuid }) => ({ url: `/services/order/${uuid}` }),
    }),
    serviceOrderLookupByCheckout: builder.query<unknown, { checkoutId: string }>({
      query: ({ checkoutId }) => ({ url: `/services/order/by-checkout/${checkoutId}` }),
    }),
    servicePaymentStatusByCheckout: builder.query<unknown, { checkoutId: string }>({
      query: ({ checkoutId }) => ({ url: `/services/payment-status/${checkoutId}` }),
    }),
    getSettings: builder.query<{ admin: AdminMe }, void>({
      query: () => "/settings",
      providesTags: ["Settings", "Me"],
    }),
    updateProfile: builder.mutation<unknown, { name: string; email: string }>({
      query: (body) => ({ url: "/settings/profile", method: "PUT", body }),
      invalidatesTags: ["Settings", "Me"],
    }),
    updatePassword: builder.mutation<
      unknown,
      { current_password: string; password: string; password_confirmation: string }
    >({
      query: (body) => ({ url: "/settings/password", method: "POST", body }),
    }),
    updatePhoto: builder.mutation<unknown, FormData>({
      query: (body) => ({ url: "/settings/photo", method: "POST", body }),
      invalidatesTags: ["Settings", "Me"],
    }),
    removePhoto: builder.mutation<unknown, void>({
      query: () => ({ url: "/settings/photo", method: "DELETE" }),
      invalidatesTags: ["Settings", "Me"],
    }),
    getFeatures: builder.query<
      {
        flags: Record<string, FeatureToggleState>;
      },
      void
    >({
      query: () => "/features",
      providesTags: ["Features"],
    }),
    updateFeature: builder.mutation<
      { flags: Record<string, FeatureToggleState> },
      { key: string; enabled: boolean }
    >({
      query: (body) => ({ url: "/features", method: "PUT", body }),
      invalidatesTags: ["Features"],
    }),
    getStaffAdmins: builder.query<{ admins: Record<string, unknown>[] }, void | undefined>({
      query: () => "/staff/admins",
      providesTags: ["Staff"],
    }),
    createStaffAdmin: builder.mutation<
      unknown,
      { name: string; email: string; password: string; password_confirmation: string }
    >({
      query: (body) => ({ url: "/staff/admins", method: "POST", body }),
      invalidatesTags: ["Staff"],
    }),
    changeStaffRole: builder.mutation<unknown, number>({
      query: (id) => ({ url: `/staff/admins/${id}/role`, method: "POST" }),
      invalidatesTags: ["Staff"],
    }),
    deleteStaffAdmin: builder.mutation<unknown, number>({
      query: (id) => ({ url: `/staff/admins/${id}`, method: "DELETE" }),
      invalidatesTags: ["Staff"],
    }),
  }),
});

export const {
  useGetMeQuery,
  useGetDashboardQuery,
  useGetUsersQuery,
  useGetUserQuery,
  useBlockUserMutation,
  useUnblockUserMutation,
  useDeleteUserMutation,
  useGetThreatAlertsQuery,
  useGetThreatAlertQuery,
  useGetSupportConversationsQuery,
  useGetSupportMessagesQuery,
  useSendSupportReplyMutation,
  useGetNotificationsQuery,
  useGetNotificationsStatusQuery,
  useSendAdminNotificationMutation,
  useGetReloadlyAirtimeQuery,
  useGetReloadlyPrepaidQuery,
  useGetReloadlyOperatorsQuery,
  useSaveOperatorMappingsMutation,
  useGetServiceTestsMetaQuery,
  usePostServiceTestAirtimeMutation,
  usePostServiceTestBundlesMutation,
  usePostServiceTestDataTopupMutation,
  useGetAnalyticsQuery,
  useGetAnalyticsLogsQuery,
  useGetAnalyticsFailuresQuery,
  useGetSchoolFeesQuery,
  useGetSchoolFeeQuery,
  useUpdateSchoolFeeStatusMutation,
  useGetTicketsQuery,
  useGetTicketQuery,
  useUpdateTicketStatusMutation,
  useGetPassportAppsQuery,
  useGetPassportAppQuery,
  useUpdatePassportStatusMutation,
  useGetPermitAppsQuery,
  useGetPermitAppQuery,
  useUpdatePermitStatusMutation,
  useGetDataCatalogueQuery,
  usePostDataCatalogueFetchMutation,
  usePostDataCatalogueFindMutation,
  useGetBalancesQuery,
  useGetServiceOrderFailuresQuery,
  useRedeliverServiceOrderMutation,
  useGetHubtelBalanceQuery,
  usePostHubtelDisbursementTopUpMutation,
  useGetReloadlyBalanceQuery,
  usePostVerifyNumberMutation,
  useGetHubtelSummaryQuery,
  useGetHubtelTransactionsQuery,
  useGetHubtelTransactionQuery,
  useDeleteHubtelTransactionMutation,
  useArchiveHubtelTransactionMutation,
  useRefreshHubtelTransactionMutation,
  useRetryHubtelCommissionMutation,
  useHubtelBatchDeleteMutation,
  useHubtelBatchArchiveMutation,
  useHubtelBatchRefreshStatusMutation,
  useHubtelTestSmsMutation,
  useHubtelTestSmsBatchMutation,
  useHubtelTestAirtimeMutation,
  useHubtelLabConfigQuery,
  useHubtelQueryBundlesMutation,
  useHubtelTestDataBundleMutation,
  useHubtelQueryUtilityMutation,
  useHubtelTestUtilityMutation,
  useHubtelTestTvMutation,
  useHubtelTestCheckoutMutation,
  useHubtelStatusCheckMutation,
  useHubtelRefundMutation,
  useHubtelSyncPendingMutation,
  useGetRecurringSubscriptionsQuery,
  useGetRecurringSubscriptionQuery,
  useGetRecurringFundingQuery,
  useGetHubnetSummaryQuery,
  useGetHubnetSkusQuery,
  useGetHubnetOffersQuery,
  useUpdateHubnetSettingsMutation,
  useCreateHubnetSkuMutation,
  useUpdateHubnetSkuMutation,
  useDeleteHubnetSkuMutation,
  useHubnetTestDeliverMutation,
  useHubnetStatusCheckMutation,
  useGetHubnetTransactionsQuery,
  useGetHubtelPayoutsQuery,
  useVerifyHubtelPayoutRecipientMutation,
  useSendHubtelPayoutMutation,
  useRefreshHubtelPayoutMutation,
  useGetHubtelFeesQuery,
  useSampleHubtelFeesMutation,
  useGetDataMartSummaryQuery,
  useGetDataMartCatalogQuery,
  useGetDataMartLaneQuery,
  useGetDataMartTransactionsQuery,
  useUpdateDataMartSettingsMutation,
  useSampleDataMartLaneMutation,
  useReconcileDataMartOrderMutation,
  useServiceOrderVerifyMutation,
  useServiceOrderCreateMutation,
  useServiceOrderPayDirectMutation,
  useServiceOrderStatusQuery,
  useLazyServiceOrderStatusQuery,
  useLazyServiceOrderLookupByCheckoutQuery,
  useLazyServicePaymentStatusByCheckoutQuery,
  useGetSettingsQuery,
  useUpdateProfileMutation,
  useUpdatePasswordMutation,
  useUpdatePhotoMutation,
  useRemovePhotoMutation,
  useGetFeaturesQuery,
  useUpdateFeatureMutation,
  useGetStaffAdminsQuery,
  useCreateStaffAdminMutation,
  useChangeStaffRoleMutation,
  useDeleteStaffAdminMutation,
} = adminApi;
