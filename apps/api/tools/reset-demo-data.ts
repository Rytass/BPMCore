import 'reflect-metadata';
import { createHash, createHmac } from 'crypto';
import { DataSource, DataSourceOptions, QueryRunner } from 'typeorm';
import {
  API_SIMULATION_MEMBER_SEEDS,
  createApiTestMemberPasswordHash,
} from '../src/app/api-simulation-members';
import { ensureApiTestMemberTable } from '../src/app/api-test-member-schema';
import {
  FILTERABLE_EXPENSE_APPROVAL_NODES,
  FILTERABLE_EXPENSE_FORM_SCHEMA,
  FILTERABLE_EXPENSE_FORM_UI_SCHEMA,
  FILTERABLE_EXPENSE_IDS,
  FILTERABLE_EXPENSE_NOTIFICATION_BODY,
  FILTERABLE_EXPENSE_TEMPLATE_DESCRIPTION,
  FILTERABLE_EXPENSE_TEMPLATE_NAME,
  readFilterableExpenseInstances,
  readFilterableExpenseNotifications,
} from '../src/app/filterable-expense-demo.seed';
import {
  API_FORM_DATA_SOURCE_OPTIONS_TABLE,
  API_FORM_DATA_SOURCE_OPTION_SEEDS,
  ensureApiFormDataSourceOptionsTable,
} from '../src/app/api-form-data-source';
// Wrapper-app reset script intentionally loads BPM source helpers directly
// because it runs through ts-node before the package is built.
// eslint-disable-next-line @nx/enforce-module-boundaries
import { buildDataSourceOptionsFromVaultEnv } from '../../../libs/bpm-core/src/lib/database/typeorm.config';
// eslint-disable-next-line @nx/enforce-module-boundaries
import { reconcileLegacyMigrationNames } from '../../../libs/bpm-core/src/lib/database/reconcile-legacy-migrations';

type SqlScalar = string | number | boolean | null | readonly string[];

type SqlCell = Readonly<{
  cast?: 'jsonb' | 'ltree' | 'uuid[]';
  value: SqlScalar;
}>;

type SeedRow = Readonly<Record<string, SqlCell>>;

const NOW = '2026-05-13T09:00:00.000Z';
const CACHE_EXPIRES_AT = '2026-12-31T23:59:59.000Z';
const EFFECTIVE_FROM = '2026-01-01';

const ORG_UNIT_IDS = {
  ACCOUNTING: '10000000-0000-4000-8000-000000000004',
  CEO_OFFICE: '10000000-0000-4000-8000-000000000002',
  CUSTOMER_SUCCESS: '10000000-0000-4000-8000-000000000009',
  FINANCE: '10000000-0000-4000-8000-000000000003',
  FINANCIAL_PLANNING: '10000000-0000-4000-8000-000000000005',
  HR: '10000000-0000-4000-8000-000000000006',
  IT: '10000000-0000-4000-8000-000000000010',
  PRODUCT: '10000000-0000-4000-8000-000000000011',
  ROOT: '10000000-0000-4000-8000-000000000001',
  SALES: '10000000-0000-4000-8000-000000000008',
} as const;

const POSITION_IDS = {
  ACCOUNT_EXECUTIVE: '20000000-0000-4000-8000-000000000008',
  CEO: '20000000-0000-4000-8000-000000000001',
  DEPARTMENT_HEAD: '20000000-0000-4000-8000-000000000003',
  FINANCE_SPECIALIST: '20000000-0000-4000-8000-000000000006',
  HR_SPECIALIST: '20000000-0000-4000-8000-000000000007',
  IT_ENGINEER: '20000000-0000-4000-8000-000000000009',
  PRODUCT_MANAGER: '20000000-0000-4000-8000-000000000010',
  SENIOR_SPECIALIST: '20000000-0000-4000-8000-000000000005',
  TEAM_LEAD: '20000000-0000-4000-8000-000000000004',
  VP: '20000000-0000-4000-8000-000000000002',
} as const;

const CATEGORY_IDS = {
  FINANCE: '40000000-0000-4000-8000-000000000001',
  HR: '40000000-0000-4000-8000-000000000002',
  IT: '40000000-0000-4000-8000-000000000003',
  SALES: '40000000-0000-4000-8000-000000000004',
  PROCUREMENT: '40000000-0000-4000-8000-000000000005',
} as const;

const FORM_IDS = {
  ACCESS: '30000000-0000-4000-8000-000000000003',
  DISCOUNT: '30000000-0000-4000-8000-000000000004',
  DYNAMIC_OPTIONS: '30000000-0000-4000-8000-000000000006',
  DYNAMIC_OPTIONS_EXPRESSION: '30000000-0000-4000-8000-000000000009',
  DYNAMIC_OPTIONS_OPTIONAL: '30000000-0000-4000-8000-000000000007',
  EXPENSE: '30000000-0000-4000-8000-000000000001',
  LEAVE: '30000000-0000-4000-8000-000000000002',
  PURCHASE: '30000000-0000-4000-8000-000000000005',
  TABLE_PURCHASE: '30000000-0000-4000-8000-000000000008',
} as const;

const FORM_VERSION_IDS = {
  ACCESS_V1: '31000000-0000-4000-8000-000000000003',
  DISCOUNT_V1: '31000000-0000-4000-8000-000000000004',
  DYNAMIC_OPTIONS_EXPRESSION_V1: '31000000-0000-4000-8000-000000000011',
  DYNAMIC_OPTIONS_OPTIONAL_V1: '31000000-0000-4000-8000-000000000009',
  DYNAMIC_OPTIONS_V1: '31000000-0000-4000-8000-000000000008',
  EXPENSE_ARCHIVED: '31000000-0000-4000-8000-000000000006',
  EXPENSE_DRAFT: '31000000-0000-4000-8000-000000000007',
  EXPENSE_V1: '31000000-0000-4000-8000-000000000001',
  LEAVE_V1: '31000000-0000-4000-8000-000000000002',
  PURCHASE_DRAFT: '31000000-0000-4000-8000-000000000005',
  TABLE_PURCHASE_V1: '31000000-0000-4000-8000-000000000010',
} as const;

const TEMPLATE_IDS = {
  ACCESS: '50000000-0000-4000-8000-000000000003',
  CEL_V2_EXPENSE: '50000000-0000-4000-8000-000000000012',
  DISCOUNT: '50000000-0000-4000-8000-000000000004',
  DYNAMIC_OPTIONS: '50000000-0000-4000-8000-000000000006',
  DYNAMIC_OPTIONS_EXPRESSION: '50000000-0000-4000-8000-000000000011',
  DYNAMIC_OPTIONS_OPTIONAL: '50000000-0000-4000-8000-000000000007',
  EXPENSE: '50000000-0000-4000-8000-000000000001',
  LEAVE: '50000000-0000-4000-8000-000000000002',
  PURCHASE: '50000000-0000-4000-8000-000000000005',
  TABLE_PURCHASE: '50000000-0000-4000-8000-000000000008',
  WEBHOOK_EXPENSE: '50000000-0000-4000-8000-000000000010',
  WEBHOOK_EXPRESSION: '50000000-0000-4000-8000-000000000013',
  WEBHOOK_LEAVE: '50000000-0000-4000-8000-000000000009',
} as const;

const TEMPLATE_VERSION_IDS = {
  ACCESS_V1: '51000000-0000-4000-8000-000000000003',
  CEL_V2_EXPENSE_V1: '51000000-0000-4000-8000-000000000014',
  DISCOUNT_V1: '51000000-0000-4000-8000-000000000004',
  DYNAMIC_OPTIONS_EXPRESSION_V1: '51000000-0000-4000-8000-000000000013',
  DYNAMIC_OPTIONS_OPTIONAL_V1: '51000000-0000-4000-8000-000000000009',
  DYNAMIC_OPTIONS_V1: '51000000-0000-4000-8000-000000000008',
  EXPENSE_ARCHIVED: '51000000-0000-4000-8000-000000000006',
  EXPENSE_V1: '51000000-0000-4000-8000-000000000001',
  LEAVE_V1: '51000000-0000-4000-8000-000000000002',
  PURCHASE_DRAFT: '51000000-0000-4000-8000-000000000005',
  TABLE_PURCHASE_V1: '51000000-0000-4000-8000-000000000010',
  WEBHOOK_EXPENSE_V1: '51000000-0000-4000-8000-000000000012',
  WEBHOOK_EXPRESSION_V1: '51000000-0000-4000-8000-000000000015',
  WEBHOOK_LEAVE_V1: '51000000-0000-4000-8000-000000000011',
} as const;

const INSTANCE_IDS = {
  ACCESS_RETURNED: '60000000-0000-4000-8000-000000000005',
  DISCOUNT_REJECTED: '60000000-0000-4000-8000-000000000004',
  DYNAMIC_OPTIONS_OPTIONAL_APPROVED: '60000000-0000-4000-8000-000000000010',
  DYNAMIC_OPTIONS_OPTIONAL_RETURNED: '60000000-0000-4000-8000-000000000009',
  DYNAMIC_OPTIONS_RETURNED: '60000000-0000-4000-8000-000000000008',
  EXPENSE_APPROVED: '60000000-0000-4000-8000-000000000003',
  EXPENSE_RUNNING: '60000000-0000-4000-8000-000000000001',
  LEAVE_APPROVED: '60000000-0000-4000-8000-000000000006',
  PURCHASE_CANCELLED: '60000000-0000-4000-8000-000000000007',
  PURCHASE_RUNNING: '60000000-0000-4000-8000-000000000002',
  TABLE_PURCHASE_RETURNED: '60000000-0000-4000-8000-000000000011',
} as const;

const TOKEN_IDS = {
  ACCESS_RETURNED: '61000000-0000-4000-8000-000000000005',
  DISCOUNT_REJECTED: '61000000-0000-4000-8000-000000000004',
  DYNAMIC_OPTIONS_OPTIONAL_APPROVED: '61000000-0000-4000-8000-000000000010',
  DYNAMIC_OPTIONS_OPTIONAL_RETURNED: '61000000-0000-4000-8000-000000000009',
  DYNAMIC_OPTIONS_RETURNED: '61000000-0000-4000-8000-000000000008',
  EXPENSE_APPROVED: '61000000-0000-4000-8000-000000000003',
  EXPENSE_RUNNING_FINANCE: '61000000-0000-4000-8000-000000000001',
  LEAVE_APPROVED: '61000000-0000-4000-8000-000000000006',
  PURCHASE_CANCELLED: '61000000-0000-4000-8000-000000000007',
  PURCHASE_RUNNING_CEO: '61000000-0000-4000-8000-000000000002',
  TABLE_PURCHASE_RETURNED: '61000000-0000-4000-8000-000000000011',
} as const;

const TASK_IDS = {
  ACCESS_RETURNED_IT: '62000000-0000-4000-8000-000000000006',
  DISCOUNT_REJECTED_MANAGER: '62000000-0000-4000-8000-000000000005',
  DYNAMIC_OPTIONS_OPTIONAL_APPROVED_MANAGER:
    '62000000-0000-4000-8000-000000000012',
  DYNAMIC_OPTIONS_OPTIONAL_RETURNED_MANAGER:
    '62000000-0000-4000-8000-000000000011',
  DYNAMIC_OPTIONS_RETURNED_MANAGER: '62000000-0000-4000-8000-000000000010',
  EXPENSE_APPROVED_FINANCE: '62000000-0000-4000-8000-000000000004',
  EXPENSE_APPROVED_MANAGER: '62000000-0000-4000-8000-000000000003',
  EXPENSE_RUNNING_FINANCE: '62000000-0000-4000-8000-000000000002',
  EXPENSE_RUNNING_MANAGER: '62000000-0000-4000-8000-000000000001',
  LEAVE_APPROVED_MANAGER: '62000000-0000-4000-8000-000000000007',
  PURCHASE_CANCELLED_MANAGER: '62000000-0000-4000-8000-000000000009',
  PURCHASE_RUNNING_CEO: '62000000-0000-4000-8000-000000000008',
  TABLE_PURCHASE_RETURNED_MANAGER: '62000000-0000-4000-8000-000000000013',
} as const;

const MEMBERS = API_SIMULATION_MEMBER_SEEDS;

const ORG_UNIT_CODE_TO_ID: Readonly<Record<string, string>> = {
  'CEO-OFFICE': ORG_UNIT_IDS.CEO_OFFICE,
  'CUSTOMER-SUCCESS': ORG_UNIT_IDS.CUSTOMER_SUCCESS,
  FIN: ORG_UNIT_IDS.FINANCE,
  'FIN-AP': ORG_UNIT_IDS.ACCOUNTING,
  'FIN-FPNA': ORG_UNIT_IDS.FINANCIAL_PLANNING,
  HR: ORG_UNIT_IDS.HR,
  IT: ORG_UNIT_IDS.IT,
  PRODUCT: ORG_UNIT_IDS.PRODUCT,
  SALES: ORG_UNIT_IDS.SALES,
};

const POSITION_CODE_TO_ID: Readonly<Record<string, string>> = {
  ACCOUNT_EXECUTIVE: POSITION_IDS.ACCOUNT_EXECUTIVE,
  CEO: POSITION_IDS.CEO,
  DEPARTMENT_HEAD: POSITION_IDS.DEPARTMENT_HEAD,
  FINANCE_SPECIALIST: POSITION_IDS.FINANCE_SPECIALIST,
  HR_SPECIALIST: POSITION_IDS.HR_SPECIALIST,
  IT_ENGINEER: POSITION_IDS.IT_ENGINEER,
  PRODUCT_MANAGER: POSITION_IDS.PRODUCT_MANAGER,
  SENIOR_SPECIALIST: POSITION_IDS.SENIOR_SPECIALIST,
  VP: POSITION_IDS.VP,
};

const EXPENSE_FORM_SCHEMA = {
  fields: [
    {
      fieldKey: 'vendorName',
      label: '供應商名稱',
      placeholder: '例如 台中精密刀具股份有限公司',
      required: true,
      type: 'text',
    },
    {
      fieldKey: 'amount',
      label: '請款金額',
      minimum: 1,
      required: true,
      type: 'money',
    },
    {
      fieldKey: 'invoiceDate',
      label: '發票日期',
      required: true,
      type: 'date',
    },
    {
      fieldKey: 'paymentType',
      label: '付款類型',
      options: [
        { label: '原物料採購', value: 'material' },
        { label: '模治具加工', value: 'tooling' },
        { label: '維修保養', value: 'maintenance' },
        { label: '差旅費用', value: 'travel' },
      ],
      required: true,
      type: 'select',
    },
    {
      acceptedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg'],
      fieldKey: 'receipt',
      label: '憑證附件',
      maxFiles: 3,
      required: false,
      type: 'file_upload',
    },
    {
      fieldKey: 'reason',
      label: '請款說明',
      required: true,
      type: 'textarea',
    },
  ],
  schemaVersion: 1,
} as const;

const LEAVE_FORM_SCHEMA = {
  fields: [
    {
      fieldKey: 'leaveType',
      label: '假別',
      options: [
        { label: '特休', value: 'annual' },
        { label: '病假', value: 'sick' },
        { label: '家庭照顧', value: 'family' },
      ],
      required: true,
      type: 'select',
    },
    { fieldKey: 'startDate', label: '開始日期', required: true, type: 'date' },
    { fieldKey: 'endDate', label: '結束日期', required: true, type: 'date' },
    {
      fieldKey: 'handoverNote',
      label: '交接事項',
      required: true,
      type: 'textarea',
    },
  ],
  schemaVersion: 1,
} as const;

const ACCESS_FORM_SCHEMA = {
  fields: [
    {
      fieldKey: 'systemName',
      label: '系統名稱',
      options: [
        { label: 'ERP', value: 'erp' },
        { label: 'MES 製造執行系統', value: 'mes' },
        { label: 'WMS 倉儲系統', value: 'wms' },
        { label: 'QMS 品質系統', value: 'qms' },
      ],
      required: true,
      type: 'select',
    },
    {
      fieldKey: 'permissionLevel',
      label: '權限等級',
      options: [
        { label: '唯讀', value: 'read' },
        { label: '編輯', value: 'write' },
        { label: '管理員', value: 'admin' },
      ],
      required: true,
      type: 'radio',
    },
    {
      fieldKey: 'businessReason',
      label: '申請原因',
      required: true,
      type: 'textarea',
    },
  ],
  schemaVersion: 1,
} as const;

const DISCOUNT_FORM_SCHEMA = {
  fields: [
    {
      fieldKey: 'customerName',
      label: '客戶 / 專案名稱',
      required: true,
      type: 'text',
    },
    {
      fieldKey: 'contractAmount',
      label: '報價金額',
      minimum: 1,
      required: true,
      type: 'money',
    },
    {
      fieldKey: 'discountRate',
      label: '折讓比例',
      maximum: 50,
      minimum: 0,
      required: true,
      type: 'number',
    },
    {
      fieldKey: 'reason',
      label: '折讓原因',
      required: true,
      type: 'textarea',
    },
  ],
  schemaVersion: 1,
} as const;

const PURCHASE_FORM_SCHEMA = {
  fields: [
    {
      fieldKey: 'itemName',
      label: '請購品項',
      required: true,
      type: 'text',
    },
    { fieldKey: 'amount', label: '請購金額', required: true, type: 'money' },
    {
      fieldKey: 'needBy',
      label: '需求交期',
      required: true,
      type: 'date',
    },
    {
      fieldKey: 'reason',
      label: '請購原因',
      required: true,
      type: 'textarea',
    },
  ],
  schemaVersion: 1,
} as const;

const DYNAMIC_OPTIONS_FORM_SCHEMA = {
  fields: [
    {
      fieldKey: 'plant',
      label: '廠別',
      options: [
        { label: '台中廠 TW01', value: 'TW01' },
        { label: '台北廠 TW02', value: 'TW02' },
      ],
      required: true,
      type: 'select',
    },
    {
      dataSource: {
        bindings: [
          {
            from: { fieldKey: 'plant', kind: 'FIELD' },
            parameter: 'plant',
          },
        ],
        key: 'demo.cost-centers',
        version: 1,
      },
      fieldKey: 'costCenterSelectSingle',
      label: '成本中心 Select 單選',
      required: true,
      type: 'select',
    },
    {
      dataSource: {
        bindings: [
          {
            from: { fieldKey: 'plant', kind: 'FIELD' },
            parameter: 'plant',
          },
        ],
        key: 'demo.cost-centers',
        version: 1,
      },
      fieldKey: 'costCenterSelectMultiple',
      label: '成本中心 Select 複選',
      mode: 'multiple',
      required: true,
      type: 'select',
    },
    {
      dataSource: {
        bindings: [
          {
            from: { fieldKey: 'plant', kind: 'FIELD' },
            parameter: 'plant',
          },
        ],
        key: 'demo.cost-centers',
        version: 1,
      },
      fieldKey: 'costCenterAutocompleteSingle',
      label: '成本中心 AutoComplete 單選',
      required: true,
      type: 'autocomplete',
    },
    {
      dataSource: {
        bindings: [
          {
            from: { fieldKey: 'plant', kind: 'FIELD' },
            parameter: 'plant',
          },
        ],
        key: 'demo.cost-centers-always',
        version: 1,
      },
      fieldKey: 'costCenterAutocompleteMultiple',
      label: '成本中心 AutoComplete 複選（每次驗證）',
      mode: 'multiple',
      required: true,
      type: 'autocomplete',
    },
    {
      dataSource: {
        bindings: [
          {
            from: { fieldKey: 'plant', kind: 'FIELD' },
            parameter: 'plant',
          },
        ],
        key: 'demo.cost-centers-complete',
        version: 1,
      },
      fieldKey: 'costCenterRadio',
      label: '成本中心 Radio',
      required: true,
      type: 'radio',
    },
    {
      dataSource: {
        bindings: [
          {
            from: { fieldKey: 'plant', kind: 'FIELD' },
            parameter: 'plant',
          },
        ],
        key: 'demo.cost-centers-complete',
        version: 1,
      },
      fieldKey: 'costCenterCheckbox',
      label: '成本中心 Checkbox',
      required: true,
      type: 'checkbox',
    },
  ],
  schemaVersion: 1,
} as const;

/**
 * Phase 23 P5: a cost center whose `plant` parameter is computed by an
 * `EXPRESSION` binding (ADR 22 §3.7) from two fields, so changing either one
 * re-queries the options. Charging another plant swaps TW01 and TW02.
 * Evaluated only by the backend, from this stored schema.
 */
const DYNAMIC_OPTIONS_EXPRESSION_FORM_SCHEMA = {
  fields: [
    {
      fieldKey: 'plant',
      label: '申請廠別',
      options: [
        { label: '台中廠 TW01', value: 'TW01' },
        { label: '台北廠 TW02', value: 'TW02' },
      ],
      required: true,
      type: 'select',
    },
    {
      fieldKey: 'chargeTo',
      label: '費用負擔',
      options: [
        { label: '本廠負擔', value: 'SELF' },
        { label: '由另一廠負擔', value: 'OTHER' },
      ],
      required: true,
      type: 'select',
    },
    {
      dataSource: {
        bindings: [
          {
            from: {
              expression:
                'form.chargeTo == "OTHER" ? (form.plant == "TW01" ? "TW02" : "TW01") : form.plant',
              kind: 'EXPRESSION',
            },
            parameter: 'plant',
          },
        ],
        key: 'demo.cost-centers',
        version: 1,
      },
      fieldKey: 'chargedCostCenter',
      label: '負擔成本中心',
      required: true,
      type: 'select',
    },
  ],
  schemaVersion: 1,
} as const;

/**
 * Companion form for `demo.cost-centers-optional-filter@1`. `costCategory` is an
 * optional field bound to the source's optional `category` parameter, so the
 * dynamic controls must stay usable while it is empty. `projectCostCenterNote`
 * is deliberately left unfilled by the archived instance below so a read-only
 * dynamic field without a value can be asserted on.
 */
const DYNAMIC_OPTIONS_OPTIONAL_FORM_SCHEMA = {
  fields: [
    {
      fieldKey: 'plant',
      label: '廠別',
      options: [
        { label: '台中廠 TW01', value: 'TW01' },
        { label: '台北廠 TW02', value: 'TW02' },
      ],
      required: true,
      type: 'select',
    },
    {
      fieldKey: 'costCategory',
      label: '費用類別（選填）',
      options: [
        { label: '資本支出 CAPEX', value: 'CAPEX' },
        { label: '營運費用 OPEX', value: 'OPEX' },
      ],
      required: false,
      type: 'select',
    },
    {
      dataSource: {
        bindings: [
          {
            from: { fieldKey: 'plant', kind: 'FIELD' },
            parameter: 'plant',
          },
          {
            from: { fieldKey: 'costCategory', kind: 'FIELD' },
            parameter: 'category',
          },
        ],
        key: 'demo.cost-centers-optional-filter',
        version: 1,
      },
      fieldKey: 'projectCostCenterSingle',
      label: '專案成本中心 單選',
      required: true,
      type: 'select',
    },
    {
      dataSource: {
        bindings: [
          {
            from: { fieldKey: 'plant', kind: 'FIELD' },
            parameter: 'plant',
          },
          {
            from: { fieldKey: 'costCategory', kind: 'FIELD' },
            parameter: 'category',
          },
        ],
        key: 'demo.cost-centers-optional-filter',
        version: 1,
      },
      fieldKey: 'projectCostCenterMultiple',
      label: '專案成本中心 複選',
      mode: 'multiple',
      required: true,
      type: 'select',
    },
    {
      dataSource: {
        bindings: [
          {
            from: { fieldKey: 'plant', kind: 'FIELD' },
            parameter: 'plant',
          },
          {
            from: { fieldKey: 'costCategory', kind: 'FIELD' },
            parameter: 'category',
          },
        ],
        key: 'demo.cost-centers-optional-filter',
        version: 1,
      },
      fieldKey: 'projectCostCenterNote',
      label: '備註成本中心（選填）',
      required: false,
      type: 'autocomplete',
    },
  ],
  schemaVersion: 1,
} as const;

const EXPENSE_FORM_UI_SCHEMA = {
  layout: [
    { fieldKey: 'vendorName', width: 'HALF' },
    { fieldKey: 'amount', width: 'HALF' },
    { fieldKey: 'invoiceDate', width: 'HALF' },
    { fieldKey: 'paymentType', width: 'HALF' },
    { fieldKey: 'receipt', width: 'FULL' },
    { fieldKey: 'reason', width: 'FULL' },
  ],
  schemaVersion: 1,
} as const;

const LEAVE_FORM_UI_SCHEMA = {
  layout: [
    { fieldKey: 'leaveType', width: 'HALF' },
    { fieldKey: 'startDate', width: 'HALF' },
    { fieldKey: 'endDate', width: 'HALF' },
    { fieldKey: 'handoverNote', width: 'FULL' },
  ],
  schemaVersion: 1,
} as const;

const ACCESS_FORM_UI_SCHEMA = {
  layout: [
    { fieldKey: 'systemName', width: 'HALF' },
    { fieldKey: 'permissionLevel', width: 'HALF' },
    { fieldKey: 'businessReason', width: 'FULL' },
  ],
  schemaVersion: 1,
} as const;

const DISCOUNT_FORM_UI_SCHEMA = {
  layout: [
    { fieldKey: 'customerName', width: 'HALF' },
    { fieldKey: 'contractAmount', width: 'HALF' },
    { fieldKey: 'discountRate', width: 'HALF' },
    { fieldKey: 'reason', width: 'FULL' },
  ],
  schemaVersion: 1,
} as const;

const PURCHASE_FORM_UI_SCHEMA = {
  layout: [
    { fieldKey: 'itemName', width: 'HALF' },
    { fieldKey: 'amount', width: 'HALF' },
    { fieldKey: 'needBy', width: 'HALF' },
    { fieldKey: 'reason', width: 'FULL' },
  ],
  schemaVersion: 1,
} as const;

const DYNAMIC_OPTIONS_FORM_UI_SCHEMA = {
  layout: [
    { fieldKey: 'plant', width: 'FULL' },
    { fieldKey: 'costCenterSelectSingle', width: 'HALF' },
    { fieldKey: 'costCenterSelectMultiple', width: 'HALF' },
    { fieldKey: 'costCenterAutocompleteSingle', width: 'HALF' },
    { fieldKey: 'costCenterAutocompleteMultiple', width: 'HALF' },
    { fieldKey: 'costCenterRadio', width: 'HALF' },
    { fieldKey: 'costCenterCheckbox', width: 'HALF' },
  ],
  schemaVersion: 1,
} as const;

const DYNAMIC_OPTIONS_EXPRESSION_FORM_UI_SCHEMA = {
  layout: [
    { fieldKey: 'plant', width: 'HALF' },
    { fieldKey: 'chargeTo', width: 'HALF' },
    { fieldKey: 'chargedCostCenter', width: 'FULL' },
  ],
  schemaVersion: 1,
} as const;

const DYNAMIC_OPTIONS_OPTIONAL_FORM_UI_SCHEMA = {
  layout: [
    { fieldKey: 'plant', width: 'HALF' },
    { fieldKey: 'costCategory', width: 'HALF' },
    { fieldKey: 'projectCostCenterSingle', width: 'HALF' },
    { fieldKey: 'projectCostCenterMultiple', width: 'HALF' },
    { fieldKey: 'projectCostCenterNote', width: 'FULL' },
  ],
  schemaVersion: 1,
} as const;

const DYNAMIC_OPTIONS_RETURNED_FORM_DATA = {
  costCenterAutocompleteMultiple: ['CC-TW01-004', 'CC-TW01-005'],
  costCenterAutocompleteSingle: 'CC-TW01-003',
  costCenterCheckbox: ['CC-TW01-007', 'CC-TW01-008'],
  costCenterRadio: 'CC-TW01-006',
  costCenterSelectMultiple: ['CC-TW01-001', 'CC-TW01-002'],
  costCenterSelectSingle: 'CC-TW01-001',
  plant: 'TW01',
} as const;

const DYNAMIC_OPTIONS_RETURNED_SNAPSHOT = {
  costCenterAutocompleteMultiple: createDynamicOptionSnapshot(
    'demo.cost-centers-always',
    1,
    DYNAMIC_OPTIONS_RETURNED_FORM_DATA.costCenterAutocompleteMultiple,
  ),
  costCenterAutocompleteSingle: createDynamicOptionSnapshot(
    'demo.cost-centers',
    1,
    [DYNAMIC_OPTIONS_RETURNED_FORM_DATA.costCenterAutocompleteSingle],
  ),
  costCenterCheckbox: createDynamicOptionSnapshot(
    'demo.cost-centers-complete',
    1,
    DYNAMIC_OPTIONS_RETURNED_FORM_DATA.costCenterCheckbox,
  ),
  costCenterRadio: createDynamicOptionSnapshot(
    'demo.cost-centers-complete',
    1,
    [DYNAMIC_OPTIONS_RETURNED_FORM_DATA.costCenterRadio],
  ),
  costCenterSelectMultiple: createDynamicOptionSnapshot(
    'demo.cost-centers',
    1,
    DYNAMIC_OPTIONS_RETURNED_FORM_DATA.costCenterSelectMultiple,
  ),
  costCenterSelectSingle: createDynamicOptionSnapshot(
    'demo.cost-centers',
    1,
    [DYNAMIC_OPTIONS_RETURNED_FORM_DATA.costCenterSelectSingle],
  ),
} as const;

/**
 * Returned case for the optional-parameter source. Every value belongs to TW01
 * and no TW01 value exists under TW02, so switching `plant` on the edit page
 * must turn the kept values invalid instead of silently revalidating.
 * `costCategory` is filled here so this case isolates the stale-to-invalid
 * transition; the unfilled optional binding is covered by the launch journey.
 */
const DYNAMIC_OPTIONS_OPTIONAL_RETURNED_FORM_DATA = {
  costCategory: 'CAPEX',
  plant: 'TW01',
  projectCostCenterMultiple: ['CC-CAPEX-TW01-002', 'CC-CAPEX-TW01-003'],
  projectCostCenterSingle: 'CC-CAPEX-TW01-001',
} as const;

const DYNAMIC_OPTIONS_OPTIONAL_RETURNED_SNAPSHOT = {
  projectCostCenterMultiple: createOptionalFilterOptionSnapshot(
    [
      ['plant', 'TW01'],
      ['category', 'CAPEX'],
    ],
    DYNAMIC_OPTIONS_OPTIONAL_RETURNED_FORM_DATA.projectCostCenterMultiple,
  ),
  projectCostCenterSingle: createOptionalFilterOptionSnapshot(
    [
      ['plant', 'TW01'],
      ['category', 'CAPEX'],
    ],
    [DYNAMIC_OPTIONS_OPTIONAL_RETURNED_FORM_DATA.projectCostCenterSingle],
  ),
} as const;

/**
 * Archived read-only case. `projectCostCenterNote` is intentionally absent from
 * both the form data and the snapshot: a read-only dynamic field that was never
 * filled has nothing to resolve and must not be reported as a broken source.
 */
const DYNAMIC_OPTIONS_OPTIONAL_APPROVED_FORM_DATA = {
  costCategory: 'CAPEX',
  plant: 'TW02',
  projectCostCenterMultiple: ['CC-CAPEX-TW02-002'],
  projectCostCenterSingle: 'CC-CAPEX-TW02-001',
} as const;

const DYNAMIC_OPTIONS_OPTIONAL_APPROVED_SNAPSHOT = {
  projectCostCenterMultiple: createOptionalFilterOptionSnapshot(
    [
      ['plant', 'TW02'],
      ['category', 'CAPEX'],
    ],
    DYNAMIC_OPTIONS_OPTIONAL_APPROVED_FORM_DATA.projectCostCenterMultiple,
  ),
  projectCostCenterSingle: createOptionalFilterOptionSnapshot(
    [
      ['plant', 'TW02'],
      ['category', 'CAPEX'],
    ],
    [DYNAMIC_OPTIONS_OPTIONAL_APPROVED_FORM_DATA.projectCostCenterSingle],
  ),
} as const;

/**
 * The table field scenario (ADR 16). One table mixes static columns with a
 * DataSource-backed one whose parameter reads the sibling `plant` cell of the
 * same row, which is the behaviour a flat form cannot express at all.
 */
const TABLE_PURCHASE_FORM_SCHEMA = {
  fields: [
    {
      fieldKey: 'purpose',
      label: '請購事由',
      required: true,
      type: 'text',
    },
    {
      addRowLabel: '新增品項',
      columns: [
        {
          fieldKey: 'plant',
          label: '廠別',
          mode: 'single',
          options: [
            { label: '台中廠 TW01', value: 'TW01' },
            { label: '台北廠 TW02', value: 'TW02' },
          ],
          required: true,
          type: 'select',
        },
        {
          dataSource: {
            bindings: [
              {
                from: { columnKey: 'plant', kind: 'ROW_FIELD' },
                parameter: 'plant',
              },
            ],
            key: 'demo.cost-centers',
            version: 1,
          },
          fieldKey: 'costCenter',
          label: '成本中心',
          mode: 'single',
          required: true,
          type: 'select',
        },
        { fieldKey: 'item', label: '品項', required: true, type: 'text' },
        { fieldKey: 'quantity', label: '數量', required: true, type: 'number' },
        { fieldKey: 'urgent', label: '急件', required: false, type: 'boolean' },
      ],
      fieldKey: 'items',
      label: '請購明細',
      maxRows: 10,
      minRows: 1,
      required: true,
      type: 'table',
    },
  ],
  schemaVersion: 1,
} as const;

const TABLE_PURCHASE_FORM_UI_SCHEMA = {
  layout: [
    { fieldKey: 'purpose', width: 'FULL' },
    // A table is always FULL width; anything else fails the publish lint.
    { fieldKey: 'items', width: 'FULL' },
  ],
  schemaVersion: 1,
} as const;

/**
 * Two rows on different plants, so the read-only view has to show each row's
 * own authoritative label rather than one shared list.
 */
const TABLE_PURCHASE_RETURNED_FORM_DATA = {
  items: [
    {
      costCenter: 'CC-TW01-001',
      item: '六角螺絲 M8',
      plant: 'TW01',
      quantity: 120,
      urgent: false,
    },
    {
      costCenter: 'CC-TW02-002',
      item: '不鏽鋼墊圈',
      plant: 'TW02',
      quantity: 40,
      urgent: true,
    },
  ],
  purpose: '產線耗材補充',
} as const;

/**
 * Snapshot keys are instance paths (ADR 16 §3.6), so each cell carries the
 * label resolved for its own row.
 */
const TABLE_PURCHASE_RETURNED_SNAPSHOT = {
  'items[0].costCenter': createTableCellOptionSnapshot('TW01', [
    'CC-TW01-001',
  ]),
  'items[1].costCenter': createTableCellOptionSnapshot('TW02', [
    'CC-TW02-002',
  ]),
} as const;

interface DynamicOptionSnapshot {
  readonly bindingHash: string;
  readonly dataSourceKey: string;
  readonly dataSourceVersion: number;
  readonly options: readonly {
    readonly label: string;
    readonly value: string;
  }[];
  readonly revalidationPolicy?: 'ALWAYS' | 'WHEN_VALUE_OR_BINDINGS_CHANGE';
  readonly validatedAt: string;
}

/**
 * `bindingHash` must match what the backend recomputes, so the binding values
 * are listed in descriptor parameter order with unbound parameters as `null`.
 */
function createOptionalFilterOptionSnapshot(
  bindingValues: readonly (readonly [string, string | null])[],
  values: readonly string[],
): DynamicOptionSnapshot {
  const dataSourceKey = 'demo.cost-centers-optional-filter';
  const dataSourceVersion = 1;

  return {
    bindingHash: createHash('sha256')
      .update(
        JSON.stringify({
          dataSourceKey,
          dataSourceVersion,
          values: bindingValues.map((entry) => [entry[0], entry[1]]),
        }),
      )
      .digest('hex'),
    dataSourceKey,
    dataSourceVersion,
    options: values.map((value) => ({
      label: readOptionalFilterOptionLabel(value),
      value,
    })),
    revalidationPolicy: 'WHEN_VALUE_OR_BINDINGS_CHANGE',
    validatedAt: '2026-05-19T04:30:00.000Z',
  };
}

function readOptionalFilterOptionLabel(value: string): string {
  const [, category, plant, sequence] = value.split('-');
  const categoryLabel = category === 'CAPEX' ? '資本支出中心' : '營運費用中心';

  return `${plant ?? 'TW01'} ${categoryLabel} ${sequence ?? value}`;
}

function createDynamicOptionSnapshot(
  dataSourceKey: string,
  dataSourceVersion: number,
  values: readonly string[],
): {
  readonly bindingHash: string;
  readonly dataSourceKey: string;
  readonly dataSourceVersion: number;
  readonly options: readonly {
    readonly label: string;
    readonly value: string;
  }[];
  readonly validatedAt: string;
} {
  return {
    bindingHash: createHash('sha256')
      .update(
        JSON.stringify({
          dataSourceKey,
          dataSourceVersion,
          values: [['plant', 'TW01']],
        }),
      )
      .digest('hex'),
    dataSourceKey,
    dataSourceVersion,
    options: values.map((value) => ({
      label: readDynamicOptionLabel(value),
      value,
    })),
    validatedAt: '2026-05-18T04:30:00.000Z',
  };
}

/**
 * Cell-level counterpart of {@link createDynamicOptionSnapshot}: the binding
 * value comes from the row rather than the form, so the hash is built from the
 * row's own plant.
 */
function createTableCellOptionSnapshot(
  plant: string,
  values: readonly string[],
): DynamicOptionSnapshot {
  const dataSourceKey = 'demo.cost-centers';
  const dataSourceVersion = 1;

  return {
    bindingHash: createHash('sha256')
      .update(
        JSON.stringify({
          dataSourceKey,
          dataSourceVersion,
          values: [['plant', plant]],
        }),
      )
      .digest('hex'),
    dataSourceKey,
    dataSourceVersion,
    options: values.map((value) => ({
      label: readDynamicOptionLabel(value),
      value,
    })),
    revalidationPolicy: 'WHEN_VALUE_OR_BINDINGS_CHANGE',
    validatedAt: '2026-05-21T04:30:00.000Z',
  };
}

function readDynamicOptionLabel(value: string): string {
  if (value === 'CC-SHARED-001') {
    return 'TW01 共用成本中心';
  }

  const [, plant, sequence] = value.split('-');

  return `${plant ?? 'TW01'} 成本中心 ${sequence ?? value}`;
}

const EXPENSE_WORKFLOW = createWorkflowDefinition({
  approvalNodes: [
    {
      id: 'manager_review',
      label: '直屬主管簽核',
      resolver: {
        baseFromInitiator: true,
        fallback: { memberId: 'member-001', type: 'DIRECT' },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      x: 220,
      y: 0,
    },
    {
      id: 'finance_review',
      label: '財務付款覆核',
      resolver: {
        fallback: { memberId: 'member-101', type: 'DIRECT' },
        orgUnitId: ORG_UNIT_IDS.FINANCE,
        type: 'ORG_UNIT_MANAGER',
      },
      x: 460,
      y: 0,
    },
  ],
});

const LEAVE_WORKFLOW = createWorkflowDefinition({
  approvalNodes: [
    {
      id: 'manager_review',
      label: '主管簽核',
      resolver: {
        baseFromInitiator: true,
        fallback: { memberId: 'member-201', type: 'DIRECT' },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      x: 220,
      y: 0,
    },
    {
      id: 'hr_record',
      label: '人資備查',
      resolver: { memberIds: ['member-201'], type: 'DIRECT' },
      x: 460,
      y: 0,
    },
  ],
});

// NOTIFY webhook demos (ADR 18). The endpoints are registered by
// `apps/api/src/app/api-demo-webhooks.ts` only outside production; the notify
// node is an asynchronous branch off the approval, as the designer draws it.
//
// Staging runs `NODE_ENV=production`, where no demo endpoint exists, so the
// same script run as `staging:reset` must not publish templates that could
// only ever fail to deliver. `BPM_SEED_WEBHOOK_DEMOS=true|false` overrides.
const SEED_WEBHOOK_DEMOS =
  process.env.BPM_SEED_WEBHOOK_DEMOS === undefined
    ? process.env.VAULT_PATH !== 'bpm_core/staging'
    : process.env.BPM_SEED_WEBHOOK_DEMOS === 'true';
const LEAVE_WEBHOOK_WORKFLOW = withNotifyBranch(
  createWorkflowDefinition({
    approvalNodes: [
      {
        id: 'manager_review',
        label: '主管簽核',
        resolver: {
          baseFromInitiator: true,
          fallback: { memberId: 'member-201', type: 'DIRECT' },
          levelsUp: 1,
          type: 'ORG_MANAGER',
        },
        x: 220,
        y: 0,
      },
    ],
  }),
  {
    afterNodeId: 'manager_review',
    id: 'notify_hr_system',
    label: '通知人資與人資系統',
    // Recipients and a webhook on one node.
    recipients: { memberIds: ['member-201'], type: 'DIRECT' },
    webhooks: [
      {
        bindings: [
          {
            from: { fieldKey: 'leaveType', kind: 'FIELD' },
            parameter: 'leaveType',
          },
          {
            from: { fieldKey: 'startDate', kind: 'FIELD' },
            parameter: 'startDate',
          },
          {
            from: { fieldKey: 'endDate', kind: 'FIELD' },
            parameter: 'endDate',
          },
          {
            from: { kind: 'CONTEXT', path: 'initiator.memberId' },
            parameter: 'applicantId',
          },
        ],
        endpoint: { key: 'demo.leave-submitted', version: 1 },
        id: 'webhook_seed_leave_hr_system',
      },
    ],
  },
);

const EXPENSE_WEBHOOK_WORKFLOW = withNotifyBranch(
  createWorkflowDefinition({
    approvalNodes: [
      {
        id: 'manager_review',
        label: '直屬主管簽核',
        resolver: {
          baseFromInitiator: true,
          fallback: { memberId: 'member-001', type: 'DIRECT' },
          levelsUp: 1,
          type: 'ORG_MANAGER',
        },
        x: 220,
        y: 0,
      },
    ],
  }),
  {
    afterNodeId: 'manager_review',
    id: 'notify_erp',
    label: '通知 ERP 付款系統',
    // Webhook only: nobody is notified in the app.
    recipients: { memberIds: [], type: 'DIRECT' },
    webhooks: [
      {
        bindings: [
          { from: { fieldKey: 'amount', kind: 'FIELD' }, parameter: 'amount' },
          {
            from: { kind: 'CONTEXT', path: 'instance.title' },
            parameter: 'caseTitle',
          },
        ],
        endpoint: { key: 'demo.purchase-approved', version: 1 },
        id: 'webhook_seed_expense_erp',
      },
    ],
  },
);

// NOTIFY webhook whose parameter is computed by an `EXPRESSION` binding
// (ADR 22 §3.7): always cel-v2, `form` is its only root and only the nine
// built-ins may be called. Seeded with the other webhook demos.
const EXPENSE_WEBHOOK_EXPRESSION_WORKFLOW = withNotifyBranch(
  createWorkflowDefinition({
    approvalNodes: [
      {
        id: 'manager_review',
        label: '直屬主管簽核',
        resolver: {
          baseFromInitiator: true,
          fallback: { memberId: 'member-001', type: 'DIRECT' },
          levelsUp: 1,
          type: 'ORG_MANAGER',
        },
        x: 220,
        y: 0,
      },
    ],
  }),
  {
    afterNodeId: 'manager_review',
    id: 'notify_erp_summary',
    label: '通知 ERP（運算式摘要）',
    recipients: { memberIds: [], type: 'DIRECT' },
    webhooks: [
      {
        bindings: [
          { from: { fieldKey: 'amount', kind: 'FIELD' }, parameter: 'amount' },
          {
            from: {
              expression: 'trim(form.vendorName) + "／" + upper(form.paymentType)',
              kind: 'EXPRESSION',
            },
            parameter: 'caseTitle',
          },
        ],
        endpoint: { key: 'demo.purchase-approved', version: 1 },
        id: 'webhook_seed_expense_erp_expression',
      },
    ],
  },
);

// cel-v2 routing demo (ADR 22 §3.3): the definition opts in with
// `expressionDialect`, and its edge conditions use what only cel-v2 has —
// the host function `demo_costBand_v1` (apps/api `api-expression-functions.ts`),
// `contains` and the `exists` macro. The default edge keeps every case routable.
const CEL_V2_EXPENSE_WORKFLOW = createCelV2ExpenseWorkflow();

const ACCESS_WORKFLOW = createWorkflowDefinition({
  approvalNodes: [
    {
      id: 'manager_review',
      label: '部門主管確認',
      resolver: {
        baseFromInitiator: true,
        fallback: { memberId: 'member-401', type: 'DIRECT' },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      x: 220,
      y: 0,
    },
    {
      id: 'it_security_review',
      label: '資訊 / MES 權限覆核',
      resolver: { memberIds: ['member-401'], type: 'DIRECT' },
      x: 460,
      y: 0,
    },
  ],
});

const DISCOUNT_WORKFLOW = createWorkflowDefinition({
  approvalNodes: [
    {
      id: 'sales_manager_review',
      label: '業務經理簽核',
      resolver: {
        baseFromInitiator: true,
        fallback: { memberId: 'member-301', type: 'DIRECT' },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      x: 220,
      y: 0,
    },
    {
      id: 'ceo_review',
      label: '總經理核准',
      resolver: { memberIds: ['member-001'], type: 'DIRECT' },
      x: 460,
      y: 0,
    },
  ],
});

const PURCHASE_WORKFLOW = createWorkflowDefinition({
  approvalNodes: [
    {
      id: 'manager_review',
      label: '單位主管簽核',
      resolver: {
        baseFromInitiator: true,
        fallback: { memberId: 'member-001', type: 'DIRECT' },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      x: 220,
      y: 0,
    },
    {
      id: 'ceo_review',
      label: '總經理核准',
      resolver: { memberIds: ['member-001'], type: 'DIRECT' },
      x: 460,
      y: 0,
    },
  ],
});

const DYNAMIC_OPTIONS_WORKFLOW = createWorkflowDefinition({
  approvalNodes: [
    {
      id: 'manager_review',
      label: '成本中心申請主管簽核',
      resolver: {
        baseFromInitiator: true,
        fallback: { memberId: 'member-101', type: 'DIRECT' },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      x: 220,
      y: 0,
    },
  ],
});

/**
 * `BPM_RESET_DB_HOST` replaces the Vault `DB_HOST` for this run only. The
 * staging secret points at the database's private VPC address, which a
 * workstation cannot reach; the same instance also answers on its public
 * address, so `staging:reset` can be run from outside the cluster with it.
 */
function applyHostOverride(
  options: DataSourceOptions,
  host: string | undefined,
): DataSourceOptions {
  return host && options.type === 'postgres' ? { ...options, host } : options;
}

async function main(): Promise<void> {
  const options = applyHostOverride(
    await buildDataSourceOptionsFromVaultEnv(process.env),
    process.env.BPM_RESET_DB_HOST?.trim(),
  );
  const dataSource = new DataSource(options);

  await dataSource.initialize();

  try {
    await reconcileLegacyMigrationNames(dataSource);
    await dataSource.runMigrations();
    await resetAndSeed(dataSource, readSchema(options));
  } finally {
    await dataSource.destroy();
  }
}

async function resetAndSeed(
  dataSource: DataSource,
  schema: string,
): Promise<void> {
  const queryRunner = dataSource.createQueryRunner();

  await queryRunner.connect();
  await queryRunner.startTransaction();

  try {
    await queryRunner.query(
      `SET search_path TO ${quoteIdentifier(schema)}, public`,
    );
    await ensureApiTestMemberTable(queryRunner);
    await ensureApiFormDataSourceOptionsTable(queryRunner);
    await truncateDemoTables(queryRunner);
    await seedApiTestMembers(queryRunner);
    await seedApiFormDataSourceOptions(queryRunner);
    await seedOrganization(queryRunner);
    await seedForms(queryRunner);
    await seedTemplates(queryRunner);
    await seedRuntimeData(queryRunner);
    await seedFilterableExpenseDemo(queryRunner);
    await queryRunner.commitTransaction();
  } catch (error: unknown) {
    await queryRunner.rollbackTransaction();
    throw error;
  } finally {
    await queryRunner.release();
  }
}

async function truncateDemoTables(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`
    TRUNCATE TABLE
      workflow_webhook_deliveries,
      attachments,
      notifications,
      notification_preferences,
      task_decisions,
      signatures,
      activity_logs,
      tasks,
      workflow_tokens,
      approval_instances,
      delegation_rules,
      approval_template_versions,
      approval_templates,
      approval_template_categories,
      form_definition_versions,
      form_definitions,
      manager_resolutions,
      memberships,
      positions,
      org_units,
      member_metadata_cache,
      member_comment_phrases,
      launch_form_drafts,
      api_test_members,
      ${API_FORM_DATA_SOURCE_OPTIONS_TABLE}
    RESTART IDENTITY CASCADE
  `);
}

async function seedApiTestMembers(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'api_test_members',
    [
      'member_id',
      'email',
      'name',
      'password_hash',
      'roles',
      'permissions',
      'custom_fields',
      'created_at',
      'updated_at',
    ],
    MEMBERS.map(
      (member): SeedRow => ({
        created_at: text(NOW),
        custom_fields: jsonb(member.customFields),
        email: text(member.email),
        member_id: text(member.memberId),
        name: text(member.name),
        password_hash: text(createApiTestMemberPasswordHash(member.password)),
        permissions: jsonb(member.permissions),
        roles: jsonb(member.roles),
        updated_at: text(NOW),
      }),
    ),
  );
}

async function seedApiFormDataSourceOptions(
  queryRunner: QueryRunner,
): Promise<void> {
  await insertRows(
    queryRunner,
    API_FORM_DATA_SOURCE_OPTIONS_TABLE,
    [
      'data_source_key',
      'data_source_version',
      'plant',
      'value',
      'label',
      'is_active',
      'sort_order',
      'category',
    ],
    API_FORM_DATA_SOURCE_OPTION_SEEDS.map(
      (seed): SeedRow => ({
        category: text(seed.category),
        data_source_key: text(seed.dataSourceKey),
        data_source_version: numberCell(seed.dataSourceVersion),
        is_active: bool(seed.isActive),
        label: text(seed.label),
        plant: text(seed.plant),
        sort_order: numberCell(seed.sortOrder),
        value: text(seed.value),
      }),
    ),
  );
}

async function seedOrganization(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'org_units',
    [
      'id',
      'parent_id',
      'code',
      'name',
      'type',
      'path',
      'metadata',
      'created_at',
      'updated_at',
    ],
    [
      {
        code: text('COMPANY'),
        created_at: text(NOW),
        id: text(ORG_UNIT_IDS.ROOT),
        metadata: jsonb({ costCenter: 'ROOT', location: '台中總廠' }),
        name: text('瑞和精密工業股份有限公司'),
        parent_id: text(null),
        path: ltree('company'),
        type: text('company'),
        updated_at: text(NOW),
      },
      {
        code: text('CEO-OFFICE'),
        created_at: text(NOW),
        id: text(ORG_UNIT_IDS.CEO_OFFICE),
        metadata: jsonb({ costCenter: 'GM-000', location: '台中總廠' }),
        name: text('總經理室'),
        parent_id: text(ORG_UNIT_IDS.ROOT),
        path: ltree('company.ceo_office'),
        type: text('department'),
        updated_at: text(NOW),
      },
      {
        code: text('FIN'),
        created_at: text(NOW),
        id: text(ORG_UNIT_IDS.FINANCE),
        metadata: jsonb({ costCenter: 'FIN-100', location: '台中總廠' }),
        name: text('財務管理部'),
        parent_id: text(ORG_UNIT_IDS.ROOT),
        path: ltree('company.finance'),
        type: text('division'),
        updated_at: text(NOW),
      },
      {
        code: text('FIN-AP'),
        created_at: text(NOW),
        id: text(ORG_UNIT_IDS.ACCOUNTING),
        metadata: jsonb({ costCenter: 'PUR-210', location: '台中總廠' }),
        name: text('採購與應付帳款課'),
        parent_id: text(ORG_UNIT_IDS.FINANCE),
        path: ltree('company.finance.accounting'),
        type: text('team'),
        updated_at: text(NOW),
      },
      {
        code: text('FIN-FPNA'),
        created_at: text(NOW),
        id: text(ORG_UNIT_IDS.FINANCIAL_PLANNING),
        metadata: jsonb({ costCenter: 'COST-120', location: '台中總廠' }),
        name: text('成本會計課'),
        parent_id: text(ORG_UNIT_IDS.FINANCE),
        path: ltree('company.finance.fpna'),
        type: text('team'),
        updated_at: text(NOW),
      },
      {
        code: text('HR'),
        created_at: text(NOW),
        id: text(ORG_UNIT_IDS.HR),
        metadata: jsonb({ costCenter: 'HR-200', location: '台中總廠' }),
        name: text('人資行政部'),
        parent_id: text(ORG_UNIT_IDS.ROOT),
        path: ltree('company.hr'),
        type: text('division'),
        updated_at: text(NOW),
      },
      {
        code: text('SALES'),
        created_at: text(NOW),
        id: text(ORG_UNIT_IDS.SALES),
        metadata: jsonb({ costCenter: 'SAL-300', location: '台北辦公室' }),
        name: text('業務管理部'),
        parent_id: text(ORG_UNIT_IDS.ROOT),
        path: ltree('company.sales'),
        type: text('division'),
        updated_at: text(NOW),
      },
      {
        code: text('CUSTOMER-SUCCESS'),
        created_at: text(NOW),
        id: text(ORG_UNIT_IDS.CUSTOMER_SUCCESS),
        metadata: jsonb({ costCenter: 'QA-510', location: '台中總廠' }),
        name: text('品質保證部'),
        parent_id: text(ORG_UNIT_IDS.ROOT),
        path: ltree('company.quality_assurance'),
        type: text('department'),
        updated_at: text(NOW),
      },
      {
        code: text('IT'),
        created_at: text(NOW),
        id: text(ORG_UNIT_IDS.IT),
        metadata: jsonb({ costCenter: 'IT-400', location: '台中總廠' }),
        name: text('資訊與製造系統部'),
        parent_id: text(ORG_UNIT_IDS.ROOT),
        path: ltree('company.it'),
        type: text('division'),
        updated_at: text(NOW),
      },
      {
        code: text('PRODUCT'),
        created_at: text(NOW),
        id: text(ORG_UNIT_IDS.PRODUCT),
        metadata: jsonb({ costCenter: 'MFG-500', location: '台中總廠' }),
        name: text('製造生產部'),
        parent_id: text(ORG_UNIT_IDS.ROOT),
        path: ltree('company.product'),
        type: text('division'),
        updated_at: text(NOW),
      },
    ],
  );

  await insertRows(
    queryRunner,
    'positions',
    ['id', 'code', 'name', 'level', 'metadata', 'created_at', 'updated_at'],
    [
      positionRow(POSITION_IDS.CEO, 'CEO', '總經理', 100, 'unlimited'),
      positionRow(POSITION_IDS.VP, 'VP', '協理 / 廠務長', 90, 1000000),
      positionRow(
        POSITION_IDS.DEPARTMENT_HEAD,
        'DEPARTMENT_HEAD',
        '部門主管',
        80,
        500000,
      ),
      positionRow(POSITION_IDS.TEAM_LEAD, 'TEAM_LEAD', '組長', 60, 150000),
      positionRow(
        POSITION_IDS.SENIOR_SPECIALIST,
        'SENIOR_SPECIALIST',
        '資深專員',
        50,
        80000,
      ),
      positionRow(
        POSITION_IDS.FINANCE_SPECIALIST,
        'FINANCE_SPECIALIST',
        '採購專員',
        45,
        50000,
      ),
      positionRow(
        POSITION_IDS.HR_SPECIALIST,
        'HR_SPECIALIST',
        '人資專員',
        45,
        50000,
      ),
      positionRow(
        POSITION_IDS.ACCOUNT_EXECUTIVE,
        'ACCOUNT_EXECUTIVE',
        '業務專員',
        45,
        100000,
      ),
      positionRow(
        POSITION_IDS.IT_ENGINEER,
        'IT_ENGINEER',
        'MES 系統工程師',
        45,
        60000,
      ),
      positionRow(
        POSITION_IDS.PRODUCT_MANAGER,
        'PRODUCT_MANAGER',
        '生管專員',
        55,
        120000,
      ),
    ],
  );

  await insertRows(
    queryRunner,
    'member_metadata_cache',
    ['member_id', 'metadata', 'fetched_at', 'expires_at'],
    MEMBERS.map(
      (member): SeedRow => ({
        expires_at: text(CACHE_EXPIRES_AT),
        fetched_at: text(NOW),
        member_id: text(member.memberId),
        metadata: jsonb({
          customFields: member.customFields,
          email: member.email,
          memberId: member.memberId,
          name: member.name,
          positionId: member.positionCode,
          primaryOrgUnitId: member.orgUnitCode,
        }),
      }),
    ),
  );

  await insertRows(
    queryRunner,
    'memberships',
    [
      'member_id',
      'org_unit_id',
      'position_id',
      'is_primary',
      'effective_from',
      'effective_to',
      'created_at',
      'updated_at',
    ],
    MEMBERS.map(
      (member): SeedRow => ({
        created_at: text(NOW),
        effective_from: text(EFFECTIVE_FROM),
        effective_to: text(null),
        is_primary: bool(true),
        member_id: text(member.memberId),
        org_unit_id: text(
          readRequiredValue(ORG_UNIT_CODE_TO_ID, member.orgUnitCode),
        ),
        position_id: text(
          readRequiredValue(POSITION_CODE_TO_ID, member.positionCode),
        ),
        updated_at: text(NOW),
      }),
    ),
  );

  await insertRows(
    queryRunner,
    'manager_resolutions',
    [
      'scope_type',
      'scope_id',
      'manager_member_id',
      'priority',
      'effective_from',
      'effective_to',
      'created_at',
    ],
    [
      managerResolution('ORG_UNIT', ORG_UNIT_IDS.ROOT, 'member-001', 10),
      managerResolution('ORG_UNIT', ORG_UNIT_IDS.CEO_OFFICE, 'member-001', 100),
      managerResolution('ORG_UNIT', ORG_UNIT_IDS.FINANCE, 'member-101', 100),
      managerResolution('ORG_UNIT', ORG_UNIT_IDS.ACCOUNTING, 'member-101', 150),
      managerResolution(
        'ORG_UNIT',
        ORG_UNIT_IDS.FINANCIAL_PLANNING,
        'member-101',
        150,
      ),
      managerResolution('ORG_UNIT', ORG_UNIT_IDS.HR, 'member-201', 100),
      managerResolution('ORG_UNIT', ORG_UNIT_IDS.SALES, 'member-301', 100),
      managerResolution(
        'ORG_UNIT',
        ORG_UNIT_IDS.CUSTOMER_SUCCESS,
        'member-301',
        150,
      ),
      managerResolution('ORG_UNIT', ORG_UNIT_IDS.IT, 'member-401', 100),
      managerResolution('ORG_UNIT', ORG_UNIT_IDS.PRODUCT, 'member-501', 100),
      managerResolution('MEMBER', 'member-102', 'member-101', 220),
      managerResolution('MEMBER', 'member-402', 'member-401', 220),
      managerResolution(
        'POSITION',
        POSITION_IDS.DEPARTMENT_HEAD,
        'member-001',
        80,
      ),
      managerResolution('POSITION', POSITION_IDS.VP, 'member-001', 90),
    ],
  );
}

async function seedForms(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'form_definitions',
    [
      'id',
      'name',
      'description',
      'current_version_id',
      'created_by_member_id',
      'created_at',
      'updated_at',
    ],
    [
      formDefinitionRow(
        FORM_IDS.EXPENSE,
        '供應商請款單',
        '原物料、模治具、委外加工與維修保養請款。',
        'member-101',
      ),
      formDefinitionRow(
        FORM_IDS.LEAVE,
        '請假申請單',
        '特休、病假與家庭照顧假申請。',
        'member-201',
      ),
      formDefinitionRow(
        FORM_IDS.ACCESS,
        '系統權限申請單',
        'ERP、MES、WMS、QMS 與內部系統權限申請。',
        'member-401',
      ),
      formDefinitionRow(
        FORM_IDS.DISCOUNT,
        '客戶報價折讓申請單',
        '客戶專案報價、量產折讓與例外條件申請。',
        'member-301',
      ),
      formDefinitionRow(
        FORM_IDS.PURCHASE,
        '請購申請單',
        '設備、備品、耗材與委外加工請購申請草稿。',
        'member-101',
      ),
      formDefinitionRow(
        FORM_IDS.DYNAMIC_OPTIONS,
        '動態成本中心申請單',
        '用 plant dependency 驗證 Select、AutoComplete、Radio 與 Checkbox 選項。',
        'member-101',
      ),
      formDefinitionRow(
        FORM_IDS.DYNAMIC_OPTIONS_EXPRESSION,
        '跨廠成本中心申請單（表達式）',
        '用 EXPRESSION binding 由申請廠別與費用負擔計算 plant 參數。',
        'member-101',
      ),
      formDefinitionRow(
        FORM_IDS.DYNAMIC_OPTIONS_OPTIONAL,
        '專案成本中心申請單',
        '用 optional category parameter 驗證未填相依欄位時仍可查詢選項。',
        'member-101',
      ),
      formDefinitionRow(
        FORM_IDS.TABLE_PURCHASE,
        '請購明細申請單（表格）',
        '用表格欄位逐列填寫請購明細，成本中心依同一列的廠別連動。',
        'member-102',
      ),
    ],
  );

  await insertRows(
    queryRunner,
    'form_definition_versions',
    [
      'id',
      'form_definition_id',
      'version',
      'status',
      'schema',
      'ui_schema',
      'published_at',
      'published_by_member_id',
      'archived_at',
      'created_at',
      'updated_at',
    ],
    [
      formVersionRow(
        FORM_VERSION_IDS.EXPENSE_V1,
        FORM_IDS.EXPENSE,
        1,
        'PUBLISHED',
        EXPENSE_FORM_SCHEMA,
        EXPENSE_FORM_UI_SCHEMA,
        '2026-05-01T02:00:00.000Z',
        'member-101',
        null,
      ),
      formVersionRow(
        FORM_VERSION_IDS.EXPENSE_ARCHIVED,
        FORM_IDS.EXPENSE,
        0,
        'ARCHIVED',
        EXPENSE_FORM_SCHEMA,
        EXPENSE_FORM_UI_SCHEMA,
        '2026-04-10T02:00:00.000Z',
        'member-101',
        '2026-05-01T01:50:00.000Z',
      ),
      formVersionRow(
        FORM_VERSION_IDS.EXPENSE_DRAFT,
        FORM_IDS.EXPENSE,
        2,
        'DRAFT',
        EXPENSE_FORM_SCHEMA,
        EXPENSE_FORM_UI_SCHEMA,
        null,
        null,
        null,
      ),
      formVersionRow(
        FORM_VERSION_IDS.LEAVE_V1,
        FORM_IDS.LEAVE,
        1,
        'PUBLISHED',
        LEAVE_FORM_SCHEMA,
        LEAVE_FORM_UI_SCHEMA,
        '2026-05-01T03:00:00.000Z',
        'member-201',
        null,
      ),
      formVersionRow(
        FORM_VERSION_IDS.ACCESS_V1,
        FORM_IDS.ACCESS,
        1,
        'PUBLISHED',
        ACCESS_FORM_SCHEMA,
        ACCESS_FORM_UI_SCHEMA,
        '2026-05-02T03:00:00.000Z',
        'member-401',
        null,
      ),
      formVersionRow(
        FORM_VERSION_IDS.DISCOUNT_V1,
        FORM_IDS.DISCOUNT,
        1,
        'PUBLISHED',
        DISCOUNT_FORM_SCHEMA,
        DISCOUNT_FORM_UI_SCHEMA,
        '2026-05-02T04:00:00.000Z',
        'member-301',
        null,
      ),
      formVersionRow(
        FORM_VERSION_IDS.PURCHASE_DRAFT,
        FORM_IDS.PURCHASE,
        1,
        'DRAFT',
        PURCHASE_FORM_SCHEMA,
        PURCHASE_FORM_UI_SCHEMA,
        null,
        null,
        null,
      ),
      formVersionRow(
        FORM_VERSION_IDS.DYNAMIC_OPTIONS_V1,
        FORM_IDS.DYNAMIC_OPTIONS,
        1,
        'PUBLISHED',
        DYNAMIC_OPTIONS_FORM_SCHEMA,
        DYNAMIC_OPTIONS_FORM_UI_SCHEMA,
        '2026-05-18T03:00:00.000Z',
        'member-101',
        null,
      ),
      formVersionRow(
        FORM_VERSION_IDS.DYNAMIC_OPTIONS_EXPRESSION_V1,
        FORM_IDS.DYNAMIC_OPTIONS_EXPRESSION,
        1,
        'PUBLISHED',
        DYNAMIC_OPTIONS_EXPRESSION_FORM_SCHEMA,
        DYNAMIC_OPTIONS_EXPRESSION_FORM_UI_SCHEMA,
        '2026-11-07T03:00:00.000Z',
        'member-101',
        null,
      ),
      formVersionRow(
        FORM_VERSION_IDS.DYNAMIC_OPTIONS_OPTIONAL_V1,
        FORM_IDS.DYNAMIC_OPTIONS_OPTIONAL,
        1,
        'PUBLISHED',
        DYNAMIC_OPTIONS_OPTIONAL_FORM_SCHEMA,
        DYNAMIC_OPTIONS_OPTIONAL_FORM_UI_SCHEMA,
        '2026-05-19T03:00:00.000Z',
        'member-101',
        null,
      ),
      formVersionRow(
        FORM_VERSION_IDS.TABLE_PURCHASE_V1,
        FORM_IDS.TABLE_PURCHASE,
        1,
        'PUBLISHED',
        TABLE_PURCHASE_FORM_SCHEMA,
        TABLE_PURCHASE_FORM_UI_SCHEMA,
        '2026-05-21T03:00:00.000Z',
        'member-102',
        null,
      ),
    ],
  );

  await updateCurrentVersion(
    queryRunner,
    'form_definitions',
    FORM_IDS.EXPENSE,
    FORM_VERSION_IDS.EXPENSE_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'form_definitions',
    FORM_IDS.LEAVE,
    FORM_VERSION_IDS.LEAVE_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'form_definitions',
    FORM_IDS.ACCESS,
    FORM_VERSION_IDS.ACCESS_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'form_definitions',
    FORM_IDS.DISCOUNT,
    FORM_VERSION_IDS.DISCOUNT_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'form_definitions',
    FORM_IDS.PURCHASE,
    FORM_VERSION_IDS.PURCHASE_DRAFT,
  );
  await updateCurrentVersion(
    queryRunner,
    'form_definitions',
    FORM_IDS.DYNAMIC_OPTIONS,
    FORM_VERSION_IDS.DYNAMIC_OPTIONS_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'form_definitions',
    FORM_IDS.DYNAMIC_OPTIONS_OPTIONAL,
    FORM_VERSION_IDS.DYNAMIC_OPTIONS_OPTIONAL_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'form_definitions',
    FORM_IDS.DYNAMIC_OPTIONS_EXPRESSION,
    FORM_VERSION_IDS.DYNAMIC_OPTIONS_EXPRESSION_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'form_definitions',
    FORM_IDS.TABLE_PURCHASE,
    FORM_VERSION_IDS.TABLE_PURCHASE_V1,
  );
}

async function seedTemplates(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'approval_template_categories',
    [
      'id',
      'name',
      'description',
      'is_active',
      'sort_order',
      'created_at',
      'updated_at',
    ],
    [
      categoryRow(
        CATEGORY_IDS.FINANCE,
        '採購請款',
        '供應商請款、請購與預算相關流程。',
        10,
      ),
      categoryRow(
        CATEGORY_IDS.HR,
        '人資行政',
        '請假、人員異動與行政申請。',
        20,
      ),
      categoryRow(
        CATEGORY_IDS.IT,
        '資訊權限',
        '系統權限、資安與設備申請。',
        30,
      ),
      categoryRow(
        CATEGORY_IDS.SALES,
        '業務報價',
        '客戶報價折讓與量產價格例外審核。',
        40,
      ),
      categoryRow(
        CATEGORY_IDS.PROCUREMENT,
        '資材採購',
        '備品耗材、委外加工與供應商管理流程草稿。',
        50,
      ),
    ],
  );

  await insertRows(
    queryRunner,
    'approval_templates',
    [
      'id',
      'name',
      'description',
      'category',
      'category_id',
      'current_version_id',
      'created_by_member_id',
      'created_at',
      'updated_at',
    ],
    [
      templateRow(
        TEMPLATE_IDS.EXPENSE,
        '供應商請款簽核',
        '單位主管先確認收料或驗收，再由財務付款覆核。',
        '採購請款',
        CATEGORY_IDS.FINANCE,
        'member-101',
      ),
      templateRow(
        TEMPLATE_IDS.LEAVE,
        '請假申請簽核',
        '主管簽核後由人資備查。',
        '人資行政',
        CATEGORY_IDS.HR,
        'member-201',
      ),
      ...readWebhookDemoRows([
      templateRow(
        TEMPLATE_IDS.WEBHOOK_LEAVE,
        '請假申請（同步人資系統）',
        '主管簽核後通知人資，並以 Webhook 將假別與日期送到人資系統。',
        '人資行政',
        CATEGORY_IDS.HR,
        'member-201',
      ),
      templateRow(
        TEMPLATE_IDS.WEBHOOK_EXPENSE,
        '供應商請款（通知 ERP）',
        '主管簽核後以 Webhook 將請款金額送到 ERP 付款系統，不另行站內通知。',
        '採購請款',
        CATEGORY_IDS.FINANCE,
        'member-101',
      ),
      templateRow(
        TEMPLATE_IDS.WEBHOOK_EXPRESSION,
        '供應商請款（運算式通知 ERP）',
        '主管簽核後以 Webhook 通知 ERP；案件標題參數由運算式組出供應商與付款類型。',
        '採購請款',
        CATEGORY_IDS.FINANCE,
        'member-101',
      ),
      ]),
      templateRow(
        TEMPLATE_IDS.CEL_V2_EXPENSE,
        '供應商請款（cel-v2 分流）',
        '以 cel-v2 條件分流：demo_costBand_v1 判定高額送總經理，急件模治具或維修送製造部主管。',
        '採購請款',
        CATEGORY_IDS.FINANCE,
        'member-101',
      ),
      templateRow(
        TEMPLATE_IDS.ACCESS,
        'ERP / MES 權限申請',
        '單位主管確認需求後，由資訊與製造系統覆核。',
        '資訊權限',
        CATEGORY_IDS.IT,
        'member-401',
      ),
      templateRow(
        TEMPLATE_IDS.DISCOUNT,
        '客戶報價折讓審核',
        '業務經理與總經理核准量產報價折讓。',
        '業務報價',
        CATEGORY_IDS.SALES,
        'member-301',
      ),
      templateRow(
        TEMPLATE_IDS.PURCHASE,
        '請購申請草稿',
        '預留備品耗材與委外加工請購流程，尚未發佈。',
        '資材採購',
        CATEGORY_IDS.PROCUREMENT,
        'member-101',
      ),
      templateRow(
        TEMPLATE_IDS.DYNAMIC_OPTIONS,
        '動態成本中心申請',
        '用 host-owned DataSource 驗證相依選項與歷史 snapshot。',
        '採購請款',
        CATEGORY_IDS.FINANCE,
        'member-101',
      ),
      templateRow(
        TEMPLATE_IDS.DYNAMIC_OPTIONS_EXPRESSION,
        '跨廠成本中心申請（表達式）',
        '用 EXPRESSION binding 驗證依賴欄位變更、重新查詢與退回重送。',
        '採購請款',
        CATEGORY_IDS.FINANCE,
        'member-101',
      ),
      templateRow(
        TEMPLATE_IDS.DYNAMIC_OPTIONS_OPTIONAL,
        '專案成本中心申請',
        '用 optional parameter binding 驗證未填相依欄位、失效值與唯讀空值顯示。',
        '採購請款',
        CATEGORY_IDS.FINANCE,
        'member-101',
      ),
      templateRow(
        TEMPLATE_IDS.TABLE_PURCHASE,
        '請購明細申請（表格）',
        '用表格欄位逐列填寫請購明細，成本中心依同一列的廠別連動查詢。',
        '採購請款',
        CATEGORY_IDS.PROCUREMENT,
        'member-102',
      ),
    ],
  );

  await insertRows(
    queryRunner,
    'approval_template_versions',
    [
      'id',
      'template_id',
      'version',
      'status',
      'workflow_definition',
      'form_definition_version_id',
      'initiator_policy_cel',
      'notification_config',
      'sla_defaults',
      'published_at',
      'published_by_member_id',
      'archived_at',
      'created_at',
      'updated_at',
    ],
    [
      templateVersionRow(
        TEMPLATE_VERSION_IDS.EXPENSE_V1,
        TEMPLATE_IDS.EXPENSE,
        1,
        'PUBLISHED',
        EXPENSE_WORKFLOW,
        FORM_VERSION_IDS.EXPENSE_V1,
        '2026-05-01T04:00:00.000Z',
        'member-101',
        null,
      ),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.EXPENSE_ARCHIVED,
        TEMPLATE_IDS.EXPENSE,
        0,
        'ARCHIVED',
        EXPENSE_WORKFLOW,
        FORM_VERSION_IDS.EXPENSE_ARCHIVED,
        '2026-04-01T04:00:00.000Z',
        'member-101',
        '2026-05-01T03:50:00.000Z',
      ),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.LEAVE_V1,
        TEMPLATE_IDS.LEAVE,
        1,
        'PUBLISHED',
        LEAVE_WORKFLOW,
        FORM_VERSION_IDS.LEAVE_V1,
        '2026-05-01T05:00:00.000Z',
        'member-201',
        null,
      ),
      ...readWebhookDemoRows([
      templateVersionRow(
        TEMPLATE_VERSION_IDS.WEBHOOK_LEAVE_V1,
        TEMPLATE_IDS.WEBHOOK_LEAVE,
        1,
        'PUBLISHED',
        LEAVE_WEBHOOK_WORKFLOW,
        FORM_VERSION_IDS.LEAVE_V1,
        '2026-09-15T05:00:00.000Z',
        'member-201',
        null,
      ),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.WEBHOOK_EXPENSE_V1,
        TEMPLATE_IDS.WEBHOOK_EXPENSE,
        1,
        'PUBLISHED',
        EXPENSE_WEBHOOK_WORKFLOW,
        FORM_VERSION_IDS.EXPENSE_V1,
        '2026-09-15T05:00:00.000Z',
        'member-101',
        null,
      ),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.WEBHOOK_EXPRESSION_V1,
        TEMPLATE_IDS.WEBHOOK_EXPRESSION,
        1,
        'PUBLISHED',
        EXPENSE_WEBHOOK_EXPRESSION_WORKFLOW,
        FORM_VERSION_IDS.EXPENSE_V1,
        '2026-11-07T05:00:00.000Z',
        'member-101',
        null,
      ),
      ]),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.CEL_V2_EXPENSE_V1,
        TEMPLATE_IDS.CEL_V2_EXPENSE,
        1,
        'PUBLISHED',
        CEL_V2_EXPENSE_WORKFLOW,
        FORM_VERSION_IDS.EXPENSE_V1,
        '2026-11-07T04:00:00.000Z',
        'member-101',
        null,
      ),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.ACCESS_V1,
        TEMPLATE_IDS.ACCESS,
        1,
        'PUBLISHED',
        ACCESS_WORKFLOW,
        FORM_VERSION_IDS.ACCESS_V1,
        '2026-05-02T05:00:00.000Z',
        'member-401',
        null,
      ),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.DISCOUNT_V1,
        TEMPLATE_IDS.DISCOUNT,
        1,
        'PUBLISHED',
        DISCOUNT_WORKFLOW,
        FORM_VERSION_IDS.DISCOUNT_V1,
        '2026-05-02T06:00:00.000Z',
        'member-301',
        null,
      ),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.PURCHASE_DRAFT,
        TEMPLATE_IDS.PURCHASE,
        1,
        'DRAFT',
        PURCHASE_WORKFLOW,
        FORM_VERSION_IDS.PURCHASE_DRAFT,
        null,
        null,
        null,
      ),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.DYNAMIC_OPTIONS_V1,
        TEMPLATE_IDS.DYNAMIC_OPTIONS,
        1,
        'PUBLISHED',
        DYNAMIC_OPTIONS_WORKFLOW,
        FORM_VERSION_IDS.DYNAMIC_OPTIONS_V1,
        '2026-05-18T04:00:00.000Z',
        'member-101',
        null,
      ),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.DYNAMIC_OPTIONS_EXPRESSION_V1,
        TEMPLATE_IDS.DYNAMIC_OPTIONS_EXPRESSION,
        1,
        'PUBLISHED',
        DYNAMIC_OPTIONS_WORKFLOW,
        FORM_VERSION_IDS.DYNAMIC_OPTIONS_EXPRESSION_V1,
        '2026-11-07T04:00:00.000Z',
        'member-101',
        null,
      ),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.DYNAMIC_OPTIONS_OPTIONAL_V1,
        TEMPLATE_IDS.DYNAMIC_OPTIONS_OPTIONAL,
        1,
        'PUBLISHED',
        DYNAMIC_OPTIONS_WORKFLOW,
        FORM_VERSION_IDS.DYNAMIC_OPTIONS_OPTIONAL_V1,
        '2026-05-19T04:00:00.000Z',
        'member-101',
        null,
      ),
      templateVersionRow(
        TEMPLATE_VERSION_IDS.TABLE_PURCHASE_V1,
        TEMPLATE_IDS.TABLE_PURCHASE,
        1,
        'PUBLISHED',
        DYNAMIC_OPTIONS_WORKFLOW,
        FORM_VERSION_IDS.TABLE_PURCHASE_V1,
        '2026-05-21T04:00:00.000Z',
        'member-102',
        null,
      ),
    ],
  );

  await updateCurrentVersion(
    queryRunner,
    'approval_templates',
    TEMPLATE_IDS.EXPENSE,
    TEMPLATE_VERSION_IDS.EXPENSE_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'approval_templates',
    TEMPLATE_IDS.LEAVE,
    TEMPLATE_VERSION_IDS.LEAVE_V1,
  );
  if (SEED_WEBHOOK_DEMOS) {
    await updateCurrentVersion(
      queryRunner,
      'approval_templates',
      TEMPLATE_IDS.WEBHOOK_LEAVE,
      TEMPLATE_VERSION_IDS.WEBHOOK_LEAVE_V1,
    );
    await updateCurrentVersion(
      queryRunner,
      'approval_templates',
      TEMPLATE_IDS.WEBHOOK_EXPENSE,
      TEMPLATE_VERSION_IDS.WEBHOOK_EXPENSE_V1,
    );
    await updateCurrentVersion(
      queryRunner,
      'approval_templates',
      TEMPLATE_IDS.WEBHOOK_EXPRESSION,
      TEMPLATE_VERSION_IDS.WEBHOOK_EXPRESSION_V1,
    );
  }
  await updateCurrentVersion(
    queryRunner,
    'approval_templates',
    TEMPLATE_IDS.CEL_V2_EXPENSE,
    TEMPLATE_VERSION_IDS.CEL_V2_EXPENSE_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'approval_templates',
    TEMPLATE_IDS.ACCESS,
    TEMPLATE_VERSION_IDS.ACCESS_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'approval_templates',
    TEMPLATE_IDS.DISCOUNT,
    TEMPLATE_VERSION_IDS.DISCOUNT_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'approval_templates',
    TEMPLATE_IDS.PURCHASE,
    TEMPLATE_VERSION_IDS.PURCHASE_DRAFT,
  );
  await updateCurrentVersion(
    queryRunner,
    'approval_templates',
    TEMPLATE_IDS.DYNAMIC_OPTIONS,
    TEMPLATE_VERSION_IDS.DYNAMIC_OPTIONS_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'approval_templates',
    TEMPLATE_IDS.DYNAMIC_OPTIONS_OPTIONAL,
    TEMPLATE_VERSION_IDS.DYNAMIC_OPTIONS_OPTIONAL_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'approval_templates',
    TEMPLATE_IDS.DYNAMIC_OPTIONS_EXPRESSION,
    TEMPLATE_VERSION_IDS.DYNAMIC_OPTIONS_EXPRESSION_V1,
  );
  await updateCurrentVersion(
    queryRunner,
    'approval_templates',
    TEMPLATE_IDS.TABLE_PURCHASE,
    TEMPLATE_VERSION_IDS.TABLE_PURCHASE_V1,
  );
}

async function seedRuntimeData(queryRunner: QueryRunner): Promise<void> {
  await seedInstances(queryRunner);
  await seedTokens(queryRunner);
  await seedTasks(queryRunner);
  await seedSignatures(queryRunner);
  await seedTaskDecisions(queryRunner);
  await seedActivityLogs(queryRunner);
  await seedAttachments(queryRunner);
  await seedNotifications(queryRunner);
  await seedDelegations(queryRunner);
}

async function seedInstances(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'approval_instances',
    [
      'id',
      'template_id',
      'template_version_id',
      'initiator_member_id',
      'initiator_metadata_snapshot',
      'workflow_snapshot',
      'form_definition_snapshot',
      'form_data',
      'form_data_option_snapshot',
      'state',
      'title',
      'started_at',
      'completed_at',
      'created_at',
      'updated_at',
    ],
    [
      instanceRow(
        INSTANCE_IDS.DYNAMIC_OPTIONS_RETURNED,
        TEMPLATE_IDS.DYNAMIC_OPTIONS,
        TEMPLATE_VERSION_IDS.DYNAMIC_OPTIONS_V1,
        'member-102',
        DYNAMIC_OPTIONS_WORKFLOW,
        DYNAMIC_OPTIONS_FORM_SCHEMA,
        DYNAMIC_OPTIONS_FORM_UI_SCHEMA,
        DYNAMIC_OPTIONS_RETURNED_FORM_DATA,
        'RETURNED',
        '動態成本中心申請：TW01',
        '2026-05-18T04:30:00.000Z',
        null,
        DYNAMIC_OPTIONS_RETURNED_SNAPSHOT,
      ),
      instanceRow(
        INSTANCE_IDS.TABLE_PURCHASE_RETURNED,
        TEMPLATE_IDS.TABLE_PURCHASE,
        TEMPLATE_VERSION_IDS.TABLE_PURCHASE_V1,
        'member-102',
        DYNAMIC_OPTIONS_WORKFLOW,
        TABLE_PURCHASE_FORM_SCHEMA,
        TABLE_PURCHASE_FORM_UI_SCHEMA,
        TABLE_PURCHASE_RETURNED_FORM_DATA,
        'RETURNED',
        '請購事由：產線耗材補充',
        '2026-05-21T04:30:00.000Z',
        null,
        TABLE_PURCHASE_RETURNED_SNAPSHOT,
      ),
      instanceRow(
        INSTANCE_IDS.DYNAMIC_OPTIONS_OPTIONAL_RETURNED,
        TEMPLATE_IDS.DYNAMIC_OPTIONS_OPTIONAL,
        TEMPLATE_VERSION_IDS.DYNAMIC_OPTIONS_OPTIONAL_V1,
        'member-102',
        DYNAMIC_OPTIONS_WORKFLOW,
        DYNAMIC_OPTIONS_OPTIONAL_FORM_SCHEMA,
        DYNAMIC_OPTIONS_OPTIONAL_FORM_UI_SCHEMA,
        DYNAMIC_OPTIONS_OPTIONAL_RETURNED_FORM_DATA,
        'RETURNED',
        '專案成本中心申請：TW01 資本支出',
        '2026-05-19T04:30:00.000Z',
        null,
        DYNAMIC_OPTIONS_OPTIONAL_RETURNED_SNAPSHOT,
      ),
      instanceRow(
        INSTANCE_IDS.DYNAMIC_OPTIONS_OPTIONAL_APPROVED,
        TEMPLATE_IDS.DYNAMIC_OPTIONS_OPTIONAL,
        TEMPLATE_VERSION_IDS.DYNAMIC_OPTIONS_OPTIONAL_V1,
        'member-102',
        DYNAMIC_OPTIONS_WORKFLOW,
        DYNAMIC_OPTIONS_OPTIONAL_FORM_SCHEMA,
        DYNAMIC_OPTIONS_OPTIONAL_FORM_UI_SCHEMA,
        DYNAMIC_OPTIONS_OPTIONAL_APPROVED_FORM_DATA,
        'APPROVED',
        '專案成本中心申請：TW02 資本支出',
        '2026-05-19T05:00:00.000Z',
        '2026-05-19T06:30:00.000Z',
        DYNAMIC_OPTIONS_OPTIONAL_APPROVED_SNAPSHOT,
      ),
      instanceRow(
        INSTANCE_IDS.EXPENSE_RUNNING,
        TEMPLATE_IDS.EXPENSE,
        TEMPLATE_VERSION_IDS.EXPENSE_V1,
        'member-102',
        EXPENSE_WORKFLOW,
        EXPENSE_FORM_SCHEMA,
        EXPENSE_FORM_UI_SCHEMA,
        {
          amount: 126800,
          invoiceDate: '2026-05-08',
          paymentType: 'tooling',
          reason: 'CNC 產線急單治具加工，品保已完成首件確認。',
          vendorName: '台中精密刀具股份有限公司',
        },
        'RUNNING',
        '供應商請款：CNC 治具加工費',
        '2026-05-10T01:10:00.000Z',
        null,
      ),
      instanceRow(
        INSTANCE_IDS.PURCHASE_RUNNING,
        TEMPLATE_IDS.EXPENSE,
        TEMPLATE_VERSION_IDS.EXPENSE_V1,
        'member-502',
        EXPENSE_WORKFLOW,
        EXPENSE_FORM_SCHEMA,
        EXPENSE_FORM_UI_SCHEMA,
        {
          amount: 382000,
          invoiceDate: '2026-05-09',
          paymentType: 'material',
          reason: '六月量產備料需先行採購鋁合金胚料。',
          vendorName: '彰化鋁材工業股份有限公司',
        },
        'RUNNING',
        '供應商請款：鋁合金胚料採購',
        '2026-05-09T02:30:00.000Z',
        null,
      ),
      instanceRow(
        INSTANCE_IDS.EXPENSE_APPROVED,
        TEMPLATE_IDS.EXPENSE,
        TEMPLATE_VERSION_IDS.EXPENSE_V1,
        'member-103',
        EXPENSE_WORKFLOW,
        EXPENSE_FORM_SCHEMA,
        EXPENSE_FORM_UI_SCHEMA,
        {
          amount: 48500,
          invoiceDate: '2026-05-03',
          paymentType: 'travel',
          reason: '新竹客戶 PPAP 審查與產線稽核差旅費。',
          vendorName: '高鐵與商務旅館',
        },
        'APPROVED',
        '供應商請款：客戶稽核差旅',
        '2026-05-03T02:00:00.000Z',
        '2026-05-05T07:20:00.000Z',
      ),
      instanceRow(
        INSTANCE_IDS.DISCOUNT_REJECTED,
        TEMPLATE_IDS.DISCOUNT,
        TEMPLATE_VERSION_IDS.DISCOUNT_V1,
        'member-302',
        DISCOUNT_WORKFLOW,
        DISCOUNT_FORM_SCHEMA,
        DISCOUNT_FORM_UI_SCHEMA,
        {
          contractAmount: 1800000,
          customerName: '華新車電股份有限公司',
          discountRate: 28,
          reason: '客戶要求量產導入前折讓，需評估毛利與模具攤提。',
        },
        'REJECTED',
        '報價折讓：華新車電 28%',
        '2026-05-06T03:40:00.000Z',
        '2026-05-06T09:15:00.000Z',
      ),
      instanceRow(
        INSTANCE_IDS.ACCESS_RETURNED,
        TEMPLATE_IDS.ACCESS,
        TEMPLATE_VERSION_IDS.ACCESS_V1,
        'member-303',
        ACCESS_WORKFLOW,
        ACCESS_FORM_SCHEMA,
        ACCESS_FORM_UI_SCHEMA,
        {
          businessReason: '需要查詢製令進度與工單派工資料，以追蹤異常批次。',
          permissionLevel: 'write',
          systemName: 'mes',
        },
        'RETURNED',
        '系統權限：MES 工單編輯權限',
        '2026-05-07T04:00:00.000Z',
        null,
      ),
      instanceRow(
        INSTANCE_IDS.LEAVE_APPROVED,
        TEMPLATE_IDS.LEAVE,
        TEMPLATE_VERSION_IDS.LEAVE_V1,
        'member-202',
        LEAVE_WORKFLOW,
        LEAVE_FORM_SCHEMA,
        LEAVE_FORM_UI_SCHEMA,
        {
          endDate: '2026-05-17',
          handoverNote: '移工宿舍點交與新人報到文件由黃主管代為確認。',
          leaveType: 'annual',
          startDate: '2026-05-16',
        },
        'APPROVED',
        '請假申請：蔡人資專員特休',
        '2026-05-08T01:20:00.000Z',
        '2026-05-08T06:40:00.000Z',
      ),
      instanceRow(
        INSTANCE_IDS.PURCHASE_CANCELLED,
        TEMPLATE_IDS.EXPENSE,
        TEMPLATE_VERSION_IDS.EXPENSE_V1,
        'member-402',
        EXPENSE_WORKFLOW,
        EXPENSE_FORM_SCHEMA,
        EXPENSE_FORM_UI_SCHEMA,
        {
          amount: 92000,
          invoiceDate: '2026-05-02',
          paymentType: 'maintenance',
          reason: '空壓機預防保養原安排外包，後續改由原廠保固處理。',
          vendorName: '中部空壓設備有限公司',
        },
        'CANCELLED',
        '供應商請款：空壓機保養',
        '2026-05-02T02:45:00.000Z',
        '2026-05-02T04:10:00.000Z',
      ),
    ],
  );
}

async function seedTokens(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'workflow_tokens',
    [
      'id',
      'instance_id',
      'current_node_id',
      'status',
      'parent_token_id',
      'created_at',
      'consumed_at',
    ],
    [
      tokenRow(
        TOKEN_IDS.DYNAMIC_OPTIONS_RETURNED,
        INSTANCE_IDS.DYNAMIC_OPTIONS_RETURNED,
        'manager_review',
        'WAITING',
        '2026-05-18T04:30:00.000Z',
        null,
      ),
      tokenRow(
        TOKEN_IDS.TABLE_PURCHASE_RETURNED,
        INSTANCE_IDS.TABLE_PURCHASE_RETURNED,
        'manager_review',
        'WAITING',
        '2026-05-21T04:30:00.000Z',
        null,
      ),
      tokenRow(
        TOKEN_IDS.DYNAMIC_OPTIONS_OPTIONAL_RETURNED,
        INSTANCE_IDS.DYNAMIC_OPTIONS_OPTIONAL_RETURNED,
        'manager_review',
        'WAITING',
        '2026-05-19T04:30:00.000Z',
        null,
      ),
      tokenRow(
        TOKEN_IDS.DYNAMIC_OPTIONS_OPTIONAL_APPROVED,
        INSTANCE_IDS.DYNAMIC_OPTIONS_OPTIONAL_APPROVED,
        'end',
        'CONSUMED',
        '2026-05-19T05:00:00.000Z',
        '2026-05-19T06:30:00.000Z',
      ),
      tokenRow(
        TOKEN_IDS.EXPENSE_RUNNING_FINANCE,
        INSTANCE_IDS.EXPENSE_RUNNING,
        'finance_review',
        'ACTIVE',
        '2026-05-10T01:10:00.000Z',
        null,
      ),
      tokenRow(
        TOKEN_IDS.PURCHASE_RUNNING_CEO,
        INSTANCE_IDS.PURCHASE_RUNNING,
        'finance_review',
        'ACTIVE',
        '2026-05-09T02:30:00.000Z',
        null,
      ),
      tokenRow(
        TOKEN_IDS.EXPENSE_APPROVED,
        INSTANCE_IDS.EXPENSE_APPROVED,
        'end',
        'CONSUMED',
        '2026-05-03T02:00:00.000Z',
        '2026-05-05T07:20:00.000Z',
      ),
      tokenRow(
        TOKEN_IDS.DISCOUNT_REJECTED,
        INSTANCE_IDS.DISCOUNT_REJECTED,
        'end',
        'CONSUMED',
        '2026-05-06T03:40:00.000Z',
        '2026-05-06T09:15:00.000Z',
      ),
      tokenRow(
        TOKEN_IDS.ACCESS_RETURNED,
        INSTANCE_IDS.ACCESS_RETURNED,
        'manager_review',
        'WAITING',
        '2026-05-07T04:00:00.000Z',
        null,
      ),
      tokenRow(
        TOKEN_IDS.LEAVE_APPROVED,
        INSTANCE_IDS.LEAVE_APPROVED,
        'end',
        'CONSUMED',
        '2026-05-08T01:20:00.000Z',
        '2026-05-08T06:40:00.000Z',
      ),
      tokenRow(
        TOKEN_IDS.PURCHASE_CANCELLED,
        INSTANCE_IDS.PURCHASE_CANCELLED,
        'manager_review',
        'CONSUMED',
        '2026-05-02T02:45:00.000Z',
        '2026-05-02T04:10:00.000Z',
      ),
    ],
  );
}

async function seedTasks(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'tasks',
    [
      'id',
      'instance_id',
      'token_id',
      'node_id',
      'original_assignee_member_id',
      'assignee_member_id',
      'delegation_chain',
      'status',
      'sla_due_at',
      'created_at',
      'opened_at',
      'completed_at',
    ],
    [
      taskRow(
        TASK_IDS.DYNAMIC_OPTIONS_RETURNED_MANAGER,
        INSTANCE_IDS.DYNAMIC_OPTIONS_RETURNED,
        TOKEN_IDS.DYNAMIC_OPTIONS_RETURNED,
        'manager_review',
        'member-101',
        'member-101',
        'PENDING',
        '2026-05-20T04:30:00.000Z',
        '2026-05-18T04:30:00.000Z',
        null,
        null,
      ),
      taskRow(
        TASK_IDS.TABLE_PURCHASE_RETURNED_MANAGER,
        INSTANCE_IDS.TABLE_PURCHASE_RETURNED,
        TOKEN_IDS.TABLE_PURCHASE_RETURNED,
        'manager_review',
        'member-101',
        'member-101',
        'PENDING',
        '2026-05-23T04:30:00.000Z',
        '2026-05-21T04:30:00.000Z',
        null,
        null,
      ),
      taskRow(
        TASK_IDS.DYNAMIC_OPTIONS_OPTIONAL_RETURNED_MANAGER,
        INSTANCE_IDS.DYNAMIC_OPTIONS_OPTIONAL_RETURNED,
        TOKEN_IDS.DYNAMIC_OPTIONS_OPTIONAL_RETURNED,
        'manager_review',
        'member-101',
        'member-101',
        'PENDING',
        '2026-05-21T04:30:00.000Z',
        '2026-05-19T04:30:00.000Z',
        null,
        null,
      ),
      taskRow(
        TASK_IDS.DYNAMIC_OPTIONS_OPTIONAL_APPROVED_MANAGER,
        INSTANCE_IDS.DYNAMIC_OPTIONS_OPTIONAL_APPROVED,
        TOKEN_IDS.DYNAMIC_OPTIONS_OPTIONAL_APPROVED,
        'manager_review',
        'member-101',
        'member-101',
        'COMPLETED',
        '2026-05-21T05:00:00.000Z',
        '2026-05-19T05:00:00.000Z',
        '2026-05-19T05:30:00.000Z',
        '2026-05-19T06:30:00.000Z',
      ),
      taskRow(
        TASK_IDS.EXPENSE_RUNNING_MANAGER,
        INSTANCE_IDS.EXPENSE_RUNNING,
        TOKEN_IDS.EXPENSE_RUNNING_FINANCE,
        'manager_review',
        'member-101',
        'member-101',
        'COMPLETED',
        '2026-05-12T02:00:00.000Z',
        '2026-05-10T01:12:00.000Z',
        '2026-05-10T01:30:00.000Z',
        '2026-05-10T02:15:00.000Z',
      ),
      taskRow(
        TASK_IDS.EXPENSE_RUNNING_FINANCE,
        INSTANCE_IDS.EXPENSE_RUNNING,
        TOKEN_IDS.EXPENSE_RUNNING_FINANCE,
        'finance_review',
        'member-101',
        'member-101',
        'PENDING',
        '2026-05-14T09:00:00.000Z',
        '2026-05-10T02:15:00.000Z',
        null,
        null,
      ),
      taskRow(
        TASK_IDS.PURCHASE_RUNNING_CEO,
        INSTANCE_IDS.PURCHASE_RUNNING,
        TOKEN_IDS.PURCHASE_RUNNING_CEO,
        'finance_review',
        'member-001',
        'member-001',
        'PENDING',
        '2026-05-10T09:00:00.000Z',
        '2026-05-09T03:00:00.000Z',
        null,
        null,
      ),
      taskRow(
        TASK_IDS.EXPENSE_APPROVED_MANAGER,
        INSTANCE_IDS.EXPENSE_APPROVED,
        TOKEN_IDS.EXPENSE_APPROVED,
        'manager_review',
        'member-101',
        'member-101',
        'COMPLETED',
        '2026-05-04T02:00:00.000Z',
        '2026-05-03T02:10:00.000Z',
        '2026-05-03T03:00:00.000Z',
        '2026-05-03T04:00:00.000Z',
      ),
      taskRow(
        TASK_IDS.EXPENSE_APPROVED_FINANCE,
        INSTANCE_IDS.EXPENSE_APPROVED,
        TOKEN_IDS.EXPENSE_APPROVED,
        'finance_review',
        'member-101',
        'member-101',
        'COMPLETED',
        '2026-05-05T02:00:00.000Z',
        '2026-05-03T04:05:00.000Z',
        '2026-05-05T06:30:00.000Z',
        '2026-05-05T07:20:00.000Z',
      ),
      taskRow(
        TASK_IDS.DISCOUNT_REJECTED_MANAGER,
        INSTANCE_IDS.DISCOUNT_REJECTED,
        TOKEN_IDS.DISCOUNT_REJECTED,
        'sales_manager_review',
        'member-301',
        'member-301',
        'COMPLETED',
        '2026-05-07T03:40:00.000Z',
        '2026-05-06T03:45:00.000Z',
        '2026-05-06T08:50:00.000Z',
        '2026-05-06T09:15:00.000Z',
      ),
      taskRow(
        TASK_IDS.ACCESS_RETURNED_IT,
        INSTANCE_IDS.ACCESS_RETURNED,
        TOKEN_IDS.ACCESS_RETURNED,
        'it_security_review',
        'member-401',
        'member-401',
        'COMPLETED',
        '2026-05-08T04:00:00.000Z',
        '2026-05-07T05:10:00.000Z',
        '2026-05-07T06:40:00.000Z',
        '2026-05-07T07:05:00.000Z',
      ),
      taskRow(
        TASK_IDS.LEAVE_APPROVED_MANAGER,
        INSTANCE_IDS.LEAVE_APPROVED,
        TOKEN_IDS.LEAVE_APPROVED,
        'manager_review',
        'member-201',
        'member-201',
        'COMPLETED',
        '2026-05-09T01:20:00.000Z',
        '2026-05-08T01:25:00.000Z',
        '2026-05-08T03:00:00.000Z',
        '2026-05-08T06:40:00.000Z',
      ),
      taskRow(
        TASK_IDS.PURCHASE_CANCELLED_MANAGER,
        INSTANCE_IDS.PURCHASE_CANCELLED,
        TOKEN_IDS.PURCHASE_CANCELLED,
        'manager_review',
        'member-401',
        'member-401',
        'CANCELLED',
        '2026-05-03T02:45:00.000Z',
        '2026-05-02T02:50:00.000Z',
        null,
        '2026-05-02T04:10:00.000Z',
      ),
    ],
  );
}

async function seedSignatures(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'signatures',
    [
      'id',
      'instance_id',
      'task_id',
      'signer_member_id',
      'algorithm',
      'signed_payload',
      'signed_payload_hash',
      'signature',
      'key_version',
      'previous_signature_hash',
      'timestamp_token',
      'signed_at',
    ],
    [
      signatureRow(
        '64000000-0000-4000-8000-000000000001',
        INSTANCE_IDS.EXPENSE_APPROVED,
        TASK_IDS.EXPENSE_APPROVED_MANAGER,
        'member-101',
        'approved-manager-expense',
        null,
        '2026-05-03T04:00:00.000Z',
      ),
      signatureRow(
        '64000000-0000-4000-8000-000000000002',
        INSTANCE_IDS.EXPENSE_APPROVED,
        TASK_IDS.EXPENSE_APPROVED_FINANCE,
        'member-101',
        'approved-finance-expense',
        '3a8932db18817962040e61fd527f40829d315a378a300fd0dfbc7ec2ea150033',
        '2026-05-05T07:20:00.000Z',
      ),
      signatureRow(
        '64000000-0000-4000-8000-000000000003',
        INSTANCE_IDS.DISCOUNT_REJECTED,
        TASK_IDS.DISCOUNT_REJECTED_MANAGER,
        'member-301',
        'rejected-discount',
        null,
        '2026-05-06T09:15:00.000Z',
      ),
      signatureRow(
        '64000000-0000-4000-8000-000000000004',
        INSTANCE_IDS.ACCESS_RETURNED,
        TASK_IDS.ACCESS_RETURNED_IT,
        'member-401',
        'returned-access',
        null,
        '2026-05-07T07:05:00.000Z',
      ),
      signatureRow(
        '64000000-0000-4000-8000-000000000005',
        INSTANCE_IDS.LEAVE_APPROVED,
        TASK_IDS.LEAVE_APPROVED_MANAGER,
        'member-201',
        'approved-leave',
        null,
        '2026-05-08T06:40:00.000Z',
      ),
    ],
  );
}

async function seedTaskDecisions(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'task_decisions',
    [
      'id',
      'task_id',
      'decided_by_member_id',
      'action',
      'comment',
      'return_to_node_id',
      'transfer_to_member_id',
      'signature_id',
      'decided_at',
    ],
    [
      decisionRow(
        '63000000-0000-4000-8000-000000000001',
        TASK_IDS.EXPENSE_RUNNING_MANAGER,
        'member-101',
        'APPROVED',
        '治具驗收與請款金額確認無誤，交由財務覆核。',
        null,
        null,
        null,
        '2026-05-10T02:15:00.000Z',
      ),
      decisionRow(
        '63000000-0000-4000-8000-000000000002',
        TASK_IDS.EXPENSE_APPROVED_MANAGER,
        'member-101',
        'APPROVED',
        '客戶稽核行程與交通住宿憑證相符。',
        null,
        null,
        '64000000-0000-4000-8000-000000000001',
        '2026-05-03T04:00:00.000Z',
      ),
      decisionRow(
        '63000000-0000-4000-8000-000000000003',
        TASK_IDS.EXPENSE_APPROVED_FINANCE,
        'member-101',
        'APPROVED',
        '憑證完整，排入付款批次。',
        null,
        null,
        '64000000-0000-4000-8000-000000000002',
        '2026-05-05T07:20:00.000Z',
      ),
      decisionRow(
        '63000000-0000-4000-8000-000000000004',
        TASK_IDS.DISCOUNT_REJECTED_MANAGER,
        'member-301',
        'REJECTED',
        '折讓幅度過高，缺少毛利試算與模具攤提說明。',
        null,
        null,
        '64000000-0000-4000-8000-000000000003',
        '2026-05-06T09:15:00.000Z',
      ),
      decisionRow(
        '63000000-0000-4000-8000-000000000005',
        TASK_IDS.ACCESS_RETURNED_IT,
        'member-401',
        'RETURNED',
        '請改申請唯讀權限，並補上工單資料使用期限。',
        'manager_review',
        null,
        '64000000-0000-4000-8000-000000000004',
        '2026-05-07T07:05:00.000Z',
      ),
      decisionRow(
        '63000000-0000-4000-8000-000000000006',
        TASK_IDS.LEAVE_APPROVED_MANAGER,
        'member-201',
        'APPROVED',
        '交接事項完整。',
        null,
        null,
        '64000000-0000-4000-8000-000000000005',
        '2026-05-08T06:40:00.000Z',
      ),
    ],
  );
}

async function seedActivityLogs(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'activity_logs',
    [
      'instance_id',
      'event_type',
      'actor_member_id',
      'node_id',
      'task_id',
      'payload',
      'created_at',
    ],
    [
      activityRow(
        INSTANCE_IDS.EXPENSE_RUNNING,
        'INSTANCE_STARTED',
        'member-102',
        'start',
        null,
        { title: '供應商請款：CNC 治具加工費' },
        '2026-05-10T01:10:00.000Z',
      ),
      activityRow(
        INSTANCE_IDS.EXPENSE_RUNNING,
        'TASK_CREATED',
        null,
        'manager_review',
        TASK_IDS.EXPENSE_RUNNING_MANAGER,
        { assigneeMemberId: 'member-101' },
        '2026-05-10T01:12:00.000Z',
      ),
      activityRow(
        INSTANCE_IDS.EXPENSE_RUNNING,
        'TASK_DECIDED',
        'member-101',
        'manager_review',
        TASK_IDS.EXPENSE_RUNNING_MANAGER,
        {
          action: 'APPROVED',
          comment: '治具驗收與請款金額確認無誤，交由財務覆核。',
        },
        '2026-05-10T02:15:00.000Z',
      ),
      activityRow(
        INSTANCE_IDS.EXPENSE_RUNNING,
        'TASK_CREATED',
        null,
        'finance_review',
        TASK_IDS.EXPENSE_RUNNING_FINANCE,
        { assigneeMemberId: 'member-101' },
        '2026-05-10T02:15:10.000Z',
      ),
      activityRow(
        INSTANCE_IDS.PURCHASE_RUNNING,
        'SLA_TRIGGERED',
        null,
        'finance_review',
        TASK_IDS.PURCHASE_RUNNING_CEO,
        { dueAt: '2026-05-10T09:00:00.000Z', type: 'SLA_OVERDUE' },
        '2026-05-11T09:05:00.000Z',
      ),
      activityRow(
        INSTANCE_IDS.DISCOUNT_REJECTED,
        'TASK_DECIDED',
        'member-301',
        'sales_manager_review',
        TASK_IDS.DISCOUNT_REJECTED_MANAGER,
        {
          action: 'REJECTED',
          comment: '折讓幅度過高，缺少毛利試算與模具攤提說明。',
        },
        '2026-05-06T09:15:00.000Z',
      ),
      activityRow(
        INSTANCE_IDS.ACCESS_RETURNED,
        'INSTANCE_RETURNED',
        'member-401',
        'it_security_review',
        TASK_IDS.ACCESS_RETURNED_IT,
        { returnToNodeId: 'manager_review' },
        '2026-05-07T07:05:00.000Z',
      ),
      activityRow(
        INSTANCE_IDS.LEAVE_APPROVED,
        'TASK_DECIDED',
        'member-201',
        'manager_review',
        TASK_IDS.LEAVE_APPROVED_MANAGER,
        { action: 'APPROVED' },
        '2026-05-08T06:40:00.000Z',
      ),
      activityRow(
        INSTANCE_IDS.PURCHASE_CANCELLED,
        'INSTANCE_CANCELLED',
        'member-402',
        'manager_review',
        TASK_IDS.PURCHASE_CANCELLED_MANAGER,
        { reason: '設備仍在保固期內，取消外包保養請款。' },
        '2026-05-02T04:10:00.000Z',
      ),
    ],
  );
}

async function seedAttachments(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'attachments',
    [
      'id',
      'instance_id',
      'task_id',
      'form_field_path',
      'uploader_member_id',
      'filename',
      'mime_type',
      'size_bytes',
      'storage_provider',
      'storage_key',
      'checksum_sha256',
      'created_at',
    ],
    [
      attachmentRow(
        '65000000-0000-4000-8000-000000000001',
        INSTANCE_IDS.EXPENSE_RUNNING,
        null,
        'receipt',
        'member-102',
        'cnc-jig-processing-invoice.pdf',
        184920,
        '2026-05-10T01:09:00.000Z',
      ),
      attachmentRow(
        '65000000-0000-4000-8000-000000000002',
        INSTANCE_IDS.EXPENSE_APPROVED,
        null,
        'receipt',
        'member-103',
        'customer-audit-travel-receipts.zip',
        392012,
        '2026-05-03T01:58:00.000Z',
      ),
    ],
  );
}

async function seedNotifications(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'notification_preferences',
    [
      'member_id',
      'in_app_enabled',
      'email_enabled',
      'email_digest_mode',
      'quiet_hours_start',
      'quiet_hours_end',
      'updated_at',
    ],
    [
      notificationPreferenceRow('member-001', 'DAILY', '19:00:00', '08:30:00'),
      notificationPreferenceRow(
        'member-101',
        'INSTANT',
        '20:00:00',
        '08:00:00',
      ),
      notificationPreferenceRow('member-201', 'INSTANT', null, null),
      notificationPreferenceRow('member-301', 'DAILY', '19:30:00', '08:30:00'),
      notificationPreferenceRow('member-401', 'INSTANT', null, null),
    ],
  );

  await insertRows(
    queryRunner,
    'notifications',
    [
      'id',
      'recipient_member_id',
      'channel',
      'type',
      'instance_id',
      'task_id',
      'title',
      'body',
      'payload',
      'status',
      'sent_at',
      'read_at',
      'created_at',
    ],
    [
      notificationRow(
        '70000000-0000-4000-8000-000000000001',
        'member-101',
        'TASK_ASSIGNED',
        INSTANCE_IDS.EXPENSE_RUNNING,
        TASK_IDS.EXPENSE_RUNNING_FINANCE,
        '待簽核：供應商請款',
        'CNC 治具加工費已通過主管簽核，等待財務覆核。',
        'SENT',
        '2026-05-10T02:15:20.000Z',
        null,
      ),
      notificationRow(
        '70000000-0000-4000-8000-000000000002',
        'member-001',
        'SLA_OVERDUE',
        INSTANCE_IDS.PURCHASE_RUNNING,
        TASK_IDS.PURCHASE_RUNNING_CEO,
        'SLA 已逾期：鋁合金胚料採購',
        '此請款已超過採購預算核准 SLA，請優先處理。',
        'SENT',
        '2026-05-11T09:05:00.000Z',
        null,
      ),
      notificationRow(
        '70000000-0000-4000-8000-000000000003',
        'member-103',
        'INSTANCE_COMPLETED',
        INSTANCE_IDS.EXPENSE_APPROVED,
        TASK_IDS.EXPENSE_APPROVED_FINANCE,
        '案件已核准',
        '客戶稽核差旅費用已完成簽核。',
        'READ',
        '2026-05-05T07:20:30.000Z',
        '2026-05-05T08:10:00.000Z',
      ),
      notificationRow(
        '70000000-0000-4000-8000-000000000004',
        'member-302',
        'INSTANCE_COMPLETED',
        INSTANCE_IDS.DISCOUNT_REJECTED,
        TASK_IDS.DISCOUNT_REJECTED_MANAGER,
        '報價折讓已拒絕',
        '華新車電 28% 報價折讓申請已被退件。',
        'READ',
        '2026-05-06T09:15:30.000Z',
        '2026-05-06T09:20:00.000Z',
      ),
      notificationRow(
        '70000000-0000-4000-8000-000000000005',
        'member-303',
        'INSTANCE_COMPLETED',
        INSTANCE_IDS.ACCESS_RETURNED,
        TASK_IDS.ACCESS_RETURNED_IT,
        '權限申請已退回',
        '請調整權限等級並補上工單資料使用期限。',
        'SENT',
        '2026-05-07T07:05:30.000Z',
        null,
      ),
    ],
  );
}

/**
 * The ADR 25 acceptance template (請款範本) and its 24 cases. The ids are the
 * constants in `filterable-expense-demo.seed.ts`; the data and its coverage
 * notes live there too.
 */
async function seedFilterableExpenseDemo(queryRunner: QueryRunner): Promise<void> {
  const workflowDefinition = createWorkflowDefinition({
    approvalNodes: FILTERABLE_EXPENSE_APPROVAL_NODES,
  });
  const instances = readFilterableExpenseInstances();

  await insertRows(
    queryRunner,
    'form_definitions',
    [
      'id',
      'name',
      'description',
      'current_version_id',
      'created_by_member_id',
      'created_at',
      'updated_at',
    ],
    [
      formDefinitionRow(
        FILTERABLE_EXPENSE_IDS.FORM_DEFINITION,
        FILTERABLE_EXPENSE_TEMPLATE_NAME,
        FILTERABLE_EXPENSE_TEMPLATE_DESCRIPTION,
        'member-102',
      ),
    ],
  );
  await insertRows(
    queryRunner,
    'form_definition_versions',
    [
      'id',
      'form_definition_id',
      'version',
      'status',
      'schema',
      'ui_schema',
      'published_at',
      'published_by_member_id',
      'archived_at',
      'created_at',
      'updated_at',
    ],
    [
      formVersionRow(
        FILTERABLE_EXPENSE_IDS.FORM_VERSION,
        FILTERABLE_EXPENSE_IDS.FORM_DEFINITION,
        1,
        'PUBLISHED',
        FILTERABLE_EXPENSE_FORM_SCHEMA,
        FILTERABLE_EXPENSE_FORM_UI_SCHEMA,
        '2026-05-22T03:00:00.000Z',
        'member-102',
        null,
      ),
    ],
  );
  await updateCurrentVersion(
    queryRunner,
    'form_definitions',
    FILTERABLE_EXPENSE_IDS.FORM_DEFINITION,
    FILTERABLE_EXPENSE_IDS.FORM_VERSION,
  );

  await insertRows(
    queryRunner,
    'approval_templates',
    [
      'id',
      'name',
      'description',
      'category',
      'category_id',
      'created_by_member_id',
      'current_version_id',
      'created_at',
      'updated_at',
    ],
    [
      templateRow(
        FILTERABLE_EXPENSE_IDS.TEMPLATE,
        FILTERABLE_EXPENSE_TEMPLATE_NAME,
        FILTERABLE_EXPENSE_TEMPLATE_DESCRIPTION,
        '採購請款',
        CATEGORY_IDS.FINANCE,
        'member-102',
      ),
    ],
  );
  await insertRows(
    queryRunner,
    'approval_template_versions',
    [
      'id',
      'template_id',
      'version',
      'status',
      'workflow_definition',
      'form_definition_version_id',
      'published_at',
      'published_by_member_id',
      'archived_at',
      'created_at',
      'updated_at',
      'initiator_policy_cel',
      'notification_config',
      'sla_defaults',
    ],
    [
      templateVersionRow(
        FILTERABLE_EXPENSE_IDS.TEMPLATE_VERSION,
        FILTERABLE_EXPENSE_IDS.TEMPLATE,
        1,
        'PUBLISHED',
        workflowDefinition,
        FILTERABLE_EXPENSE_IDS.FORM_VERSION,
        '2026-05-22T04:00:00.000Z',
        'member-102',
        null,
      ),
    ],
  );
  await updateCurrentVersion(
    queryRunner,
    'approval_templates',
    FILTERABLE_EXPENSE_IDS.TEMPLATE,
    FILTERABLE_EXPENSE_IDS.TEMPLATE_VERSION,
  );

  await insertRows(
    queryRunner,
    'approval_instances',
    [
      'id',
      'template_id',
      'template_version_id',
      'initiator_member_id',
      'initiator_metadata_snapshot',
      'workflow_snapshot',
      'form_definition_snapshot',
      'form_data',
      'form_data_option_snapshot',
      'state',
      'title',
      'started_at',
      'completed_at',
      'created_at',
      'updated_at',
    ],
    instances.map((instance) =>
      instanceRow(
        instance.id,
        FILTERABLE_EXPENSE_IDS.TEMPLATE,
        FILTERABLE_EXPENSE_IDS.TEMPLATE_VERSION,
        instance.initiatorMemberId,
        workflowDefinition,
        FILTERABLE_EXPENSE_FORM_SCHEMA,
        FILTERABLE_EXPENSE_FORM_UI_SCHEMA,
        instance.formData,
        instance.state,
        instance.title,
        instance.startedAt,
        instance.completedAt,
        instance.optionSnapshot,
        instance.updatedAt,
      ),
    ),
  );

  await insertRows(
    queryRunner,
    'workflow_tokens',
    [
      'id',
      'instance_id',
      'current_node_id',
      'status',
      'parent_token_id',
      'created_at',
      'consumed_at',
    ],
    instances.map((instance) =>
      tokenRow(
        instance.token.id,
        instance.id,
        instance.token.currentNodeId,
        instance.token.status,
        instance.token.createdAt,
        instance.token.consumedAt,
      ),
    ),
  );

  await insertRows(
    queryRunner,
    'tasks',
    [
      'id',
      'instance_id',
      'token_id',
      'node_id',
      'original_assignee_member_id',
      'assignee_member_id',
      'delegation_chain',
      'status',
      'sla_due_at',
      'created_at',
      'opened_at',
      'completed_at',
    ],
    instances.flatMap((instance) =>
      instance.tasks.map((task) =>
        taskRow(
          task.id,
          instance.id,
          instance.token.id,
          task.nodeId,
          task.assigneeMemberId,
          task.assigneeMemberId,
          task.status,
          task.slaDueAt,
          task.createdAt,
          task.openedAt,
          task.completedAt,
        ),
      ),
    ),
  );

  await insertRows(
    queryRunner,
    'notifications',
    [
      'id',
      'recipient_member_id',
      'channel',
      'type',
      'instance_id',
      'task_id',
      'title',
      'body',
      'payload',
      'status',
      'sent_at',
      'read_at',
      'created_at',
    ],
    readFilterableExpenseNotifications().map((notification) =>
      notificationRow(
        notification.id,
        notification.recipientMemberId,
        'WORKFLOW_NOTIFICATION',
        notification.instanceId,
        null,
        notification.title,
        FILTERABLE_EXPENSE_NOTIFICATION_BODY,
        'SENT',
        notification.sentAt,
        null,
      ),
    ),
  );
}

async function seedDelegations(queryRunner: QueryRunner): Promise<void> {
  await insertRows(
    queryRunner,
    'delegation_rules',
    [
      'id',
      'principal_member_id',
      'agent_member_id',
      'scope_type',
      'scope_template_ids',
      'scope_condition_cel',
      'priority',
      'start_at',
      'end_at',
      'requires_confirmation',
      'status',
      'created_by_member_id',
      'created_at',
      'updated_at',
      'revoked_at',
      'revoked_by_member_id',
    ],
    [
      delegationRow(
        '80000000-0000-4000-8000-000000000001',
        'member-101',
        'member-103',
        'TEMPLATE_LIST',
        [TEMPLATE_IDS.EXPENSE],
        null,
        120,
        '2026-05-12T00:00:00.000Z',
        '2026-05-20T23:59:59.000Z',
        false,
        'ACTIVE',
        'member-101',
        null,
        null,
      ),
      delegationRow(
        '80000000-0000-4000-8000-000000000002',
        'member-401',
        'member-402',
        'CONDITION_BASED',
        [],
        'form.systemName == "cloud-console"',
        90,
        '2026-05-01T00:00:00.000Z',
        null,
        true,
        'ACTIVE',
        'member-401',
        null,
        null,
      ),
      delegationRow(
        '80000000-0000-4000-8000-000000000003',
        'member-301',
        'member-303',
        'ALL',
        [],
        null,
        50,
        '2026-04-01T00:00:00.000Z',
        '2026-04-30T23:59:59.000Z',
        false,
        'EXPIRED',
        'member-301',
        null,
        null,
      ),
      delegationRow(
        '80000000-0000-4000-8000-000000000004',
        'member-201',
        'member-202',
        'ALL',
        [],
        null,
        80,
        '2026-05-01T00:00:00.000Z',
        '2026-05-31T23:59:59.000Z',
        false,
        'REVOKED',
        'member-201',
        '2026-05-09T02:00:00.000Z',
        'member-201',
      ),
    ],
  );
}

function createWorkflowDefinition({
  approvalNodes,
}: {
  readonly approvalNodes: readonly {
    readonly id: string;
    readonly label: string;
    readonly resolver: Readonly<Record<string, unknown>>;
    readonly x: number;
    readonly y: number;
  }[];
}): Readonly<Record<string, unknown>> {
  const nodes = [
    {
      data: { label: '開始' },
      id: 'start',
      position: { x: 0, y: 0 },
      type: 'startEvent',
    },
    ...approvalNodes.map((node) => ({
      data: {
        allowAddSigner: true,
        allowReject: true,
        allowTransfer: true,
        approverResolver: node.resolver,
        decisionPolicy: { type: 'SINGLE' },
        label: node.label,
        returnBehavior: {
          allowReturn: true,
          allowedTargets: 'PREVIOUS',
          resubmitStrategy: 'FROM_RETURN_POINT',
        },
        sla: {
          // `warningAt` is a 0–1 fraction of the SLA window, not a percentage.
          calendar: 'BUSINESS_DAY',
          duration: 'P2D',
          onTimeout: 'REMIND',
          warningAt: 0.75,
        },
      },
      id: node.id,
      position: { x: node.x, y: node.y },
      type: 'userTask',
    })),
    {
      data: { endState: 'APPROVED', label: '完成' },
      id: 'end',
      position: { x: 220 + approvalNodes.length * 240, y: 0 },
      type: 'endEvent',
    },
  ];
  const edgeNodes = ['start', ...approvalNodes.map((node) => node.id), 'end'];
  const edges = edgeNodes.slice(0, -1).map((source, index) => ({
    data: {},
    id: `edge-${source}-${edgeNodes[index + 1]}`,
    source,
    target: edgeNodes[index + 1],
    type: 'smoothstep',
  }));

  return {
    edges,
    meta: { diagramVersion: 'manufacturing-seed-2026-05-18', schemaVersion: 1 },
    nodes,
  };
}

/**
 * The cel-v2 routing demo on the supplier payment form (`EXPENSE_FORM_SCHEMA`):
 * after the manager, a HIGH cost band goes to the general manager, an urgent
 * tooling or maintenance payment to the manufacturing head, and anything else
 * ends. Every expression passes the cel-v2 publish lint against that form.
 */
function createCelV2ExpenseWorkflow(): Readonly<Record<string, unknown>> {
  const base = createWorkflowDefinition({
    approvalNodes: [
      {
        id: 'manager_review',
        label: '直屬主管簽核',
        resolver: {
          baseFromInitiator: true,
          fallback: { memberId: 'member-101', type: 'DIRECT' },
          levelsUp: 1,
          type: 'ORG_MANAGER',
        },
        x: 220,
        y: 0,
      },
      {
        id: 'ceo_review',
        label: '高額總經理核准',
        resolver: { memberIds: ['member-001'], type: 'DIRECT' },
        x: 700,
        y: -160,
      },
      {
        id: 'plant_review',
        label: '急件製造部覆核',
        resolver: { memberIds: ['member-501'], type: 'DIRECT' },
        x: 700,
        y: 160,
      },
    ],
  });
  const nodes = base['nodes'] as readonly Readonly<Record<string, unknown>>[];
  const branch = (
    id: string,
    target: string,
    data: Readonly<Record<string, unknown>>,
  ): Readonly<Record<string, unknown>> => ({
    data,
    id,
    source: 'gateway_cost',
    target,
    type: 'smoothstep',
  });
  const edge = (source: string, target: string): Readonly<Record<string, unknown>> => ({
    data: {},
    id: `edge-${source}-${target}`,
    source,
    target,
    type: 'smoothstep',
  });

  return {
    ...base,
    edges: [
      edge('start', 'manager_review'),
      edge('manager_review', 'gateway_cost'),
      branch('edge-gateway_cost-ceo_review', 'ceo_review', {
        condition: 'demo_costBand_v1(form.amount) == "HIGH"',
        label: '高額（demo_costBand_v1）',
      }),
      branch('edge-gateway_cost-plant_review', 'plant_review', {
        condition:
          'form.reason.contains("急件") && ["tooling", "maintenance"].exists(t, t == form.paymentType)',
        label: '急件模治具／維修',
      }),
      branch('edge-gateway_cost-end', 'end', {
        isDefault: true,
        label: '其他情況',
      }),
      edge('ceo_review', 'end'),
      edge('plant_review', 'end'),
    ],
    expressionDialect: 'cel-v2',
    nodes: [
      ...nodes,
      {
        data: { direction: 'split', label: '金額與急件分流', triggerMode: 'AND' },
        id: 'gateway_cost',
        position: { x: 460, y: 0 },
        type: 'exclusiveGateway',
      },
    ],
  };
}

function readWebhookDemoRows(rows: readonly SeedRow[]): readonly SeedRow[] {
  return SEED_WEBHOOK_DEMOS ? rows : [];
}

/**
 * Adds a NOTIFY node as an asynchronous branch off `afterNodeId`: the
 * approval still flows on to its next node, and the notify node, which may
 * not have outgoing edges, ends its own branch.
 */
function withNotifyBranch(
  workflow: Readonly<Record<string, unknown>>,
  notify: {
    readonly afterNodeId: string;
    readonly id: string;
    readonly label: string;
    readonly recipients: Readonly<Record<string, unknown>>;
    readonly webhooks: readonly Readonly<Record<string, unknown>>[];
  },
): Readonly<Record<string, unknown>> {
  const nodes = workflow['nodes'] as readonly Readonly<
    Record<string, unknown>
  >[];
  const edges = workflow['edges'] as readonly Readonly<
    Record<string, unknown>
  >[];
  const anchor = nodes.find((node) => node['id'] === notify.afterNodeId);
  const anchorPosition = (anchor?.['position'] ?? { x: 0, y: 0 }) as {
    readonly x: number;
    readonly y: number;
  };

  return {
    ...workflow,
    edges: [
      ...edges,
      {
        data: {},
        id: `edge-${notify.afterNodeId}-${notify.id}`,
        source: notify.afterNodeId,
        target: notify.id,
        type: 'smoothstep',
      },
    ],
    nodes: [
      ...nodes,
      {
        data: {
          action: {
            channels: ['IN_APP'],
            recipients: notify.recipients,
            type: 'NOTIFY',
            webhooks: notify.webhooks,
          },
          label: notify.label,
          triggerMode: 'AND',
        },
        id: notify.id,
        position: { x: anchorPosition.x + 120, y: anchorPosition.y + 160 },
        type: 'serviceTask',
      },
    ],
  };
}

function formDefinitionRow(
  id: string,
  name: string,
  description: string,
  createdByMemberId: string,
): SeedRow {
  return {
    created_at: text(NOW),
    created_by_member_id: text(createdByMemberId),
    current_version_id: text(null),
    description: text(description),
    id: text(id),
    name: text(name),
    updated_at: text(NOW),
  };
}

function formVersionRow(
  id: string,
  formDefinitionId: string,
  version: number,
  status: string,
  schema: unknown,
  uiSchema: unknown,
  publishedAt: string | null,
  publishedByMemberId: string | null,
  archivedAt: string | null,
): SeedRow {
  return {
    archived_at: text(archivedAt),
    created_at: text(NOW),
    form_definition_id: text(formDefinitionId),
    id: text(id),
    published_at: text(publishedAt),
    published_by_member_id: text(publishedByMemberId),
    schema: jsonb(schema),
    status: text(status),
    ui_schema: jsonb(uiSchema),
    updated_at: text(NOW),
    version: numberCell(version),
  };
}

function templateRow(
  id: string,
  name: string,
  description: string,
  category: string,
  categoryId: string,
  createdByMemberId: string,
): SeedRow {
  return {
    category: text(category),
    category_id: text(categoryId),
    created_at: text(NOW),
    created_by_member_id: text(createdByMemberId),
    current_version_id: text(null),
    description: text(description),
    id: text(id),
    name: text(name),
    updated_at: text(NOW),
  };
}

function templateVersionRow(
  id: string,
  templateId: string,
  version: number,
  status: string,
  workflowDefinition: unknown,
  formDefinitionVersionId: string,
  publishedAt: string | null,
  publishedByMemberId: string | null,
  archivedAt: string | null,
): SeedRow {
  return {
    archived_at: text(archivedAt),
    created_at: text(NOW),
    form_definition_version_id: text(formDefinitionVersionId),
    id: text(id),
    initiator_policy_cel: text(null),
    notification_config: jsonb({
      channels: ['IN_APP'],
      taskAssigned: true,
    }),
    published_at: text(publishedAt),
    published_by_member_id: text(publishedByMemberId),
    sla_defaults: jsonb({ duration: 'P2D', warningAt: 75 }),
    status: text(status),
    template_id: text(templateId),
    updated_at: text(NOW),
    version: numberCell(version),
    workflow_definition: jsonb(workflowDefinition),
  };
}

function instanceRow(
  id: string,
  templateId: string,
  templateVersionId: string,
  initiatorMemberId: string,
  workflowSnapshot: unknown,
  formSchema: unknown,
  formUiSchema: unknown,
  formData: unknown,
  state: string,
  title: string,
  startedAt: string,
  completedAt: string | null,
  formDataOptionSnapshot: unknown = {},
  updatedAt: string | null = null,
): SeedRow {
  return {
    completed_at: text(completedAt),
    created_at: text(startedAt),
    form_data: jsonb(formData),
    form_data_option_snapshot: jsonb(formDataOptionSnapshot),
    form_definition_snapshot: jsonb({
      schema: formSchema,
      uiSchema: formUiSchema,
    }),
    id: text(id),
    initiator_member_id: text(initiatorMemberId),
    initiator_metadata_snapshot: jsonb(readMemberMetadata(initiatorMemberId)),
    started_at: text(startedAt),
    state: text(state),
    template_id: text(templateId),
    template_version_id: text(templateVersionId),
    title: text(title),
    updated_at: text(updatedAt ?? completedAt ?? NOW),
    workflow_snapshot: jsonb(workflowSnapshot),
  };
}

function tokenRow(
  id: string,
  instanceId: string,
  currentNodeId: string,
  status: string,
  createdAt: string,
  consumedAt: string | null,
): SeedRow {
  return {
    consumed_at: text(consumedAt),
    created_at: text(createdAt),
    current_node_id: text(currentNodeId),
    id: text(id),
    instance_id: text(instanceId),
    parent_token_id: text(null),
    status: text(status),
  };
}

function taskRow(
  id: string,
  instanceId: string,
  tokenId: string,
  nodeId: string,
  originalAssigneeMemberId: string,
  assigneeMemberId: string,
  status: string,
  slaDueAt: string,
  createdAt: string,
  openedAt: string | null,
  completedAt: string | null,
): SeedRow {
  return {
    assignee_member_id: text(assigneeMemberId),
    completed_at: text(completedAt),
    created_at: text(createdAt),
    delegation_chain: jsonb([]),
    id: text(id),
    instance_id: text(instanceId),
    node_id: text(nodeId),
    opened_at: text(openedAt),
    original_assignee_member_id: text(originalAssigneeMemberId),
    sla_due_at: text(slaDueAt),
    status: text(status),
    token_id: text(tokenId),
  };
}

function signatureRow(
  id: string,
  instanceId: string,
  taskId: string,
  signerMemberId: string,
  _hashPrefix: string,
  previousSignatureHash: string | null,
  signedAt: string,
): SeedRow {
  const signedPayload = { actionAt: signedAt, signerMemberId, taskId };
  const signedPayloadHash = hashStableJson(signedPayload);

  return {
    algorithm: text('HMAC-SHA256'),
    id: text(id),
    instance_id: text(instanceId),
    key_version: numberCell(1),
    previous_signature_hash: text(previousSignatureHash),
    signature: text(
      createHmac('sha256', 'bpm-core-local-signature-key-v1')
        .update(signedPayloadHash)
        .digest('base64'),
    ),
    signed_at: text(signedAt),
    signed_payload: jsonb(signedPayload),
    signed_payload_hash: text(signedPayloadHash),
    signer_member_id: text(signerMemberId),
    task_id: text(taskId),
    timestamp_token: text(null),
  };
}

function hashStableJson(value: unknown): string {
  return createHash('sha256').update(stableStringify(value)).digest('hex');
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }

  return `{${Object.entries(value as Readonly<Record<string, unknown>>)
    .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey))
    .map(
      ([key, entryValue]) =>
        `${JSON.stringify(key)}:${stableStringify(entryValue)}`,
    )
    .join(',')}}`;
}

function decisionRow(
  id: string,
  taskId: string,
  decidedByMemberId: string,
  action: string,
  comment: string | null,
  returnToNodeId: string | null,
  transferToMemberId: string | null,
  signatureId: string | null,
  decidedAt: string,
): SeedRow {
  return {
    action: text(action),
    comment: text(comment),
    decided_at: text(decidedAt),
    decided_by_member_id: text(decidedByMemberId),
    id: text(id),
    return_to_node_id: text(returnToNodeId),
    signature_id: text(signatureId),
    task_id: text(taskId),
    transfer_to_member_id: text(transferToMemberId),
  };
}

function activityRow(
  instanceId: string,
  eventType: string,
  actorMemberId: string | null,
  nodeId: string | null,
  taskId: string | null,
  payload: unknown,
  createdAt: string,
): SeedRow {
  return {
    actor_member_id: text(actorMemberId),
    created_at: text(createdAt),
    event_type: text(eventType),
    instance_id: text(instanceId),
    node_id: text(nodeId),
    payload: jsonb(payload),
    task_id: text(taskId),
  };
}

function attachmentRow(
  id: string,
  instanceId: string,
  taskId: string | null,
  formFieldPath: string,
  uploaderMemberId: string,
  filename: string,
  sizeBytes: number,
  createdAt: string,
): SeedRow {
  return {
    checksum_sha256: text(`${id.replace(/-/g, '')}checksum`),
    created_at: text(createdAt),
    filename: text(filename),
    form_field_path: text(formFieldPath),
    id: text(id),
    instance_id: text(instanceId),
    mime_type: text(
      filename.endsWith('.pdf') ? 'application/pdf' : 'application/zip',
    ),
    size_bytes: text(String(sizeBytes)),
    storage_key: text(`demo/${id}/${filename}`),
    storage_provider: text('local'),
    task_id: text(taskId),
    uploader_member_id: text(uploaderMemberId),
  };
}

function notificationPreferenceRow(
  memberId: string,
  digestMode: string,
  quietHoursStart: string | null,
  quietHoursEnd: string | null,
): SeedRow {
  return {
    email_digest_mode: text(digestMode),
    email_enabled: bool(true),
    in_app_enabled: bool(true),
    member_id: text(memberId),
    quiet_hours_end: text(quietHoursEnd),
    quiet_hours_start: text(quietHoursStart),
    updated_at: text(NOW),
  };
}

function notificationRow(
  id: string,
  recipientMemberId: string,
  typeValue: string,
  instanceId: string,
  taskId: string | null,
  title: string,
  body: string,
  status: string,
  sentAt: string,
  readAt: string | null,
): SeedRow {
  return {
    body: text(body),
    channel: text('IN_APP'),
    created_at: text(sentAt),
    id: text(id),
    instance_id: text(instanceId),
    payload: jsonb({ instanceId, taskId }),
    read_at: text(readAt),
    recipient_member_id: text(recipientMemberId),
    sent_at: text(sentAt),
    status: text(status),
    task_id: text(taskId),
    title: text(title),
    type: text(typeValue),
  };
}

function delegationRow(
  id: string,
  principalMemberId: string,
  agentMemberId: string,
  scopeType: string,
  scopeTemplateIds: readonly string[],
  scopeConditionCel: string | null,
  priority: number,
  startAt: string,
  endAt: string | null,
  requiresConfirmation: boolean,
  status: string,
  createdByMemberId: string,
  revokedAt: string | null,
  revokedByMemberId: string | null,
): SeedRow {
  return {
    agent_member_id: text(agentMemberId),
    created_at: text(NOW),
    created_by_member_id: text(createdByMemberId),
    end_at: text(endAt),
    id: text(id),
    principal_member_id: text(principalMemberId),
    priority: numberCell(priority),
    requires_confirmation: bool(requiresConfirmation),
    revoked_at: text(revokedAt),
    revoked_by_member_id: text(revokedByMemberId),
    scope_condition_cel: text(scopeConditionCel),
    scope_template_ids: uuidArray(scopeTemplateIds),
    scope_type: text(scopeType),
    start_at: text(startAt),
    status: text(status),
    updated_at: text(NOW),
  };
}

function categoryRow(
  id: string,
  name: string,
  description: string,
  sortOrder: number,
): SeedRow {
  return {
    created_at: text(NOW),
    description: text(description),
    id: text(id),
    is_active: bool(true),
    name: text(name),
    sort_order: numberCell(sortOrder),
    updated_at: text(NOW),
  };
}

function positionRow(
  id: string,
  code: string,
  name: string,
  level: number,
  approvalLimit: number | string,
): SeedRow {
  return {
    code: text(code),
    created_at: text(NOW),
    id: text(id),
    level: numberCell(level),
    metadata: jsonb({ approvalLimit }),
    name: text(name),
    updated_at: text(NOW),
  };
}

function managerResolution(
  scopeType: string,
  scopeId: string,
  managerMemberId: string,
  priority: number,
): SeedRow {
  return {
    created_at: text(NOW),
    effective_from: text(EFFECTIVE_FROM),
    effective_to: text(null),
    manager_member_id: text(managerMemberId),
    priority: numberCell(priority),
    scope_id: text(scopeId),
    scope_type: text(scopeType),
  };
}

async function updateCurrentVersion(
  queryRunner: QueryRunner,
  table: string,
  id: string,
  currentVersionId: string,
): Promise<void> {
  await queryRunner.query(
    `UPDATE ${quoteIdentifier(table)}
     SET current_version_id = $1,
         updated_at = $2
     WHERE id = $3`,
    [currentVersionId, NOW, id],
  );
}

async function insertRows(
  queryRunner: QueryRunner,
  table: string,
  columns: readonly string[],
  rows: readonly SeedRow[],
): Promise<void> {
  if (!rows.length) {
    return;
  }

  const columnCount = columns.length;
  const placeholders = rows
    .map((row, rowIndex): string => {
      const values = columns
        .map((column, columnIndex): string => {
          const parameterIndex = rowIndex * columnCount + columnIndex + 1;
          const cast = row[column].cast ? `::${row[column].cast}` : '';

          return `$${parameterIndex}${cast}`;
        })
        .join(', ');

      return `(${values})`;
    })
    .join(',\n');
  const parameters = rows.flatMap((row): SqlScalar[] =>
    columns.map((column): SqlScalar => row[column].value),
  );

  await queryRunner.query(
    `INSERT INTO ${quoteIdentifier(table)} (${columns
      .map(quoteIdentifier)
      .join(', ')})
     VALUES ${placeholders}`,
    parameters,
  );
}

function readMemberMetadata(
  memberId: string,
): Readonly<Record<string, unknown>> {
  const member = MEMBERS.find((candidate) => candidate.memberId === memberId);

  if (!member) {
    return {
      customFields: {},
      email: `${memberId}@example.internal`,
      memberId,
      name: memberId,
      positionId: null,
      primaryOrgUnitId: null,
    };
  }

  return {
    customFields: { employeeNo: member.memberId.replace('member-', 'EMP-') },
    email: member.email,
    memberId: member.memberId,
    name: member.name,
    positionId: member.positionCode,
    primaryOrgUnitId: member.orgUnitCode,
  };
}

function readRequiredValue(
  values: Readonly<Record<string, string>>,
  key: string,
): string {
  const value = values[key];

  if (!value) {
    throw new Error(`Missing wrapper app seed value for ${key}`);
  }

  return value;
}

function readSchema(options: DataSourceOptions): string {
  if ('schema' in options && typeof options.schema === 'string') {
    return options.schema;
  }

  throw new Error('DataSource options did not include a PostgreSQL schema');
}

function quoteIdentifier(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function text(value: string | null): SqlCell {
  return { value };
}

function numberCell(value: number): SqlCell {
  return { value };
}

function bool(value: boolean): SqlCell {
  return { value };
}

function jsonb(value: unknown): SqlCell {
  return { cast: 'jsonb', value: JSON.stringify(value) };
}

function ltree(value: string): SqlCell {
  return { cast: 'ltree', value };
}

function uuidArray(value: readonly string[]): SqlCell {
  return { cast: 'uuid[]', value };
}

void main()
  .then((): void => {
    console.log(
      'Wrapper app database was reset with Taiwan manufacturing seed data.',
    );
  })
  .catch((error: unknown): void => {
    console.error(error);
    process.exitCode = 1;
  });
