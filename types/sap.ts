export type SapCredentials = {
  baseUrl: string
  companyDb: string
  userName: string
  password: string
}

//* whole cookie strings, e.g. 'B1SESSION=abc', routeid only comes behind the sap load balancer
export type SapAuthCookies = {
  b1session: string
  routeid?: string
}

export type SapResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; code: string; message: string }

//* service layer query options, sent as the url query string
export type SapQuery = {
  $select?: string
  $filter?: string
  $orderby?: string
  $top?: number
  $skip?: number
  $expand?: string
}

export type SapCollection<T> = { value: T[] }

export type SapYesNo = 'tYES' | 'tNO'
export type SapCardType = 'cCustomer' | 'cSupplier' | 'cLid'
export type SapCompanyPrivate = 'cCompany' | 'cPrivate' | 'cGovernment' | 'cEmployee'
export type SapAddressType = 'bo_BillTo' | 'bo_ShipTo'
export type SapGroupType = 'bbpgt_CustomerGroup' | 'bbpgt_VendorGroup'

export type SapBPAddress = {
  AddressName: string
  AddressName2?: string | null
  AddressName3?: string | null
  AddressType: SapAddressType
  Street?: string | null
  Block?: string | null
  City?: string | null
  ZipCode?: string | null
  State?: string | null
  Country?: string | null
  BPCode?: string
  RowNum?: number
}

export type SapContactEmployee = {
  Name: string
  Title?: string | null
  Position?: string | null
  E_Mail?: string | null
  Address?: string | null
  Phone1?: string | null
  Phone2?: string | null
  MobilePhone?: string | null
  Active?: SapYesNo
  CardCode?: string
  InternalCode?: number
}

export type SapBusinessPartner = {
  CardCode: string
  CardName: string
  CardType: SapCardType
  GroupCode: number
  Currency?: string | null
  FederalTaxID?: string | null
  CompanyPrivate?: SapCompanyPrivate
  SalesPersonCode?: number | null
  Phone1?: string | null
  Phone2?: string | null
  Cellular?: string | null
  EmailAddress?: string | null
  Website?: string | null
  BilltoDefault?: string | null
  ShipToDefault?: string | null
  ContactPerson?: string | null
  PriceListNum?: number | null
  Valid?: SapYesNo
  Frozen?: SapYesNo
  //* sap's advanced status, the dates and remarks of each flag
  ValidFrom?: string | null
  ValidTo?: string | null
  ValidRemarks?: string | null
  FrozenFrom?: string | null
  FrozenTo?: string | null
  FrozenRemarks?: string | null
  Series?: number
  CreateDate?: string | null
  CreateTime?: string | null
  UpdateDate?: string | null
  UpdateTime?: string | null
  BPAddresses?: SapBPAddress[]
  ContactEmployees?: SapContactEmployee[]
}

//* the body sap takes on create and update, a contact's InternalCode only on an existing row
export type SapBusinessPartnerBody = Partial<Omit<SapBusinessPartner, 'BPAddresses' | 'ContactEmployees'>> & {
  BPAddresses?: Omit<SapBPAddress, 'BPCode' | 'RowNum'>[]
  ContactEmployees?: Omit<SapContactEmployee, 'CardCode'>[]
}

export type SapBusinessPartnerGroup = { Code: number; Name: string; Type: SapGroupType }
export type SapCurrency = { Code: string; Name: string }
export type SapSalesPerson = { SalesEmployeeCode: number; SalesEmployeeName: string; Active: SapYesNo }
export type SapCountry = { Code: string; Name: string }
export type SapState = { Code: string; Name: string; Country: string }
export type SapSeries = {
  Series: number
  Name: string
  IsManual?: SapYesNo
  Locked?: SapYesNo
}

export type SapItemType = 'itItems' | 'itLabor' | 'itTravel' | 'itFixedAssets'

export type SapItem = {
  ItemCode: string
  ItemName: string
  ItemType: SapItemType
  ItemsGroupCode: number
  InventoryItem?: SapYesNo
  SalesItem?: SapYesNo
  PurchaseItem?: SapYesNo
  WTLiable?: SapYesNo
  Manufacturer?: number | null
  SalesVATGroup?: string | null
  ItemPrices?: SapItemPrice[]
  Valid?: SapYesNo
  Frozen?: SapYesNo
  Series?: number
  CreateDate?: string | null
  CreateTime?: string | null
  UpdateDate?: string | null
  UpdateTime?: string | null
}

export type SapItemPrice = { PriceList: number; Price: number | null; Currency: string | null }

//* Date is 'yyyy-MM-dd', quantity drives volume discounts
export type SapItemPriceParams = { ItemPriceParams: { CardCode: string; ItemCode: string; UoMQuantity: number; Date: string } }

//* Currency is '' when sap has no price, Discount is a percent
export type SapItemPriceResult = { Price: number; Currency: string; Discount: number }

export type SapItemBody = Partial<Omit<SapItem, 'ItemPrices'>>

export type SapItemGroup = { Number: number; GroupName: string }
export type SapManufacturer = { Code: number; ManufacturerName: string }
export type SapVatGroupLine = { Effectivefrom: string; Rate: number }
export type SapVatGroup = { Code: string; Name: string; Category: string; Inactive: SapYesNo; VatGroups_Lines?: SapVatGroupLine[] }

export type SapEmployee = {
  EmployeeID: number
  EmployeeCode: string | null
  FirstName: string | null
  LastName: string | null
  Department: number | null
  Active?: SapYesNo
}

export type SapDepartment = { Code: number; Name: string; Description?: string | null }

//* object code 2 is business partners, the sub type picks customer, vendor or lead
export type SapDocumentTypeParams = { DocumentTypeParams: { Document: string; DocumentSubType?: string } }

export type SapDocType = 'dDocument_Items' | 'dDocument_Service'
export type SapDocumentStatus = 'bost_Open' | 'bost_Close' | 'bost_Paid' | 'bost_Delivered'

export type SapDocumentLine = {
  LineNum?: number
  ItemCode?: string | null
  ItemDescription?: string | null
  Quantity?: number
  UnitPrice?: number
  DiscountPercent?: number
  VatGroup?: string | null
  AccountCode?: string | null
  Currency?: string | null //* the unit price's currency
  Rate?: number //* the line currency's rate on the document date
  LineTotal?: number //* local currency
  RowTotalFC?: number //* document currency, 0 on a local currency document
  //* base document link, set on a line copied from another document
  BaseType?: number | null
  BaseEntry?: number | null
  BaseLine?: number | null
  LineStatus?: 'bost_Open' | 'bost_Close'
  RemainingOpenQuantity?: number //* quantity not yet copied to a target document
}

//* a text row sits after the line at AfterLineNumber, -1 puts it first
export type SapDocumentSpecialLine = {
  LineNum?: number
  LineType: 'dslt_Text'
  AfterLineNumber: number
  OrderNumber?: number //* order among the text rows after the same line
  LineText: string
}

//* shared by sales quotations and sales orders, the sap sales documents with the same lines
export type SapSalesDocument = {
  DocEntry: number
  DocNum: number
  Series: number
  DocType: SapDocType
  CardCode: string
  CardName: string | null
  ContactPersonCode: number | null
  NumAtCard: string | null
  DocCurrency: string | null
  DocumentStatus: SapDocumentStatus
  Cancelled: SapYesNo
  DocDate: string
  DocDueDate: string
  TaxDate: string
  SalesPersonCode: number | null
  DocumentsOwner: number | null
  Comments: string | null
  PayToCode: string | null
  Address: string | null
  DiscountPercent: number
  //* terms and conditions udfs
  U_TC_Payment?: string | null
  U_TC_Delivery?: string | null
  U_TC_Validity?: string | null
  U_TC_ImplemService?: string | null
  U_TC_Remarks?: string | null
  U_TC_Assumptions?: string | null
  //! these three are local currency, the Fc ones hold a foreign document's own amounts
  TotalDiscount: number
  VatSum: number
  DocTotal: number
  DocRate: number //* 1 on a local currency document
  TotalDiscountFC: number
  VatSumFc: number
  DocTotalFc: number
  DocumentLines: SapDocumentLine[]
  DocumentSpecialLines: SapDocumentSpecialLine[]
  CreationDate?: string | null
  DocTime?: string | null //* creation time, 'HH:mm:ss'
  UpdateDate?: string | null
  UpdateTime?: string | null
}

export type SapQuotation = SapSalesDocument

//* ship-to sits next to the bill-to on an order
export type SapOrder = SapSalesDocument & { ShipToCode: string | null; Address2: string | null }

//* sap sets the number, status and totals itself
type SapSalesDocumentReadOnly =
  | 'DocEntry'
  | 'DocNum'
  | 'DocumentStatus'
  | 'Cancelled'
  | 'TotalDiscount'
  | 'VatSum'
  | 'DocTotal'
  | 'DocRate'
  | 'TotalDiscountFC'
  | 'VatSumFc'
  | 'DocTotalFc'
  | 'CreationDate'
  | 'DocTime'
  | 'UpdateDate'
  | 'UpdateTime'

export type SapQuotationBody = Partial<Omit<SapQuotation, SapSalesDocumentReadOnly>>
export type SapOrderBody = Partial<Omit<SapOrder, SapSalesDocumentReadOnly>>

export type SapGLAccount = { Code: string; Name: string }
