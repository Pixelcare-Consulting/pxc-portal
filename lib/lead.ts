import type { Lead, Prisma } from '@/prisma/generated/client'
import { ConvertLeadForm } from '@/schema/lead'
import { SapBusinessPartnerBody } from '@/types/sap'
import { DEFAULT_LEAD_ADDRESS_NAME, LEAD_SAP_STATUS, LEAD_SAP_STATUS_FILTER_ID } from '@/constants/lead'
import { NO_SALES_EMPLOYEE_CODE } from '@/constants/business-partner'
import { toNullable } from '@/lib/sap/utils'

export function toLeadSapStatusLabel(lead: Pick<Lead, 'cardCode' | 'convertedAt'>) {
  if (lead.convertedAt) return LEAD_SAP_STATUS.CUSTOMER
  return lead.cardCode ? LEAD_SAP_STATUS.SAP_LEAD : LEAD_SAP_STATUS.PORTAL_ONLY
}

const LEAD_SAP_STATUS_WHERE: Record<string, Prisma.LeadWhereInput> = {
  [LEAD_SAP_STATUS.PORTAL_ONLY]: { cardCode: null, convertedAt: null },
  [LEAD_SAP_STATUS.SAP_LEAD]: { cardCode: { not: null }, convertedAt: null },
  [LEAD_SAP_STATUS.CUSTOMER]: { convertedAt: { not: null } }
}

//* sap status has no column, so its picks become a rule on the code and convert date
export function splitSapStatusFilter(columnFilters: { id: string; value: unknown }[]) {
  const otherFilters = columnFilters.filter((filter) => filter.id !== LEAD_SAP_STATUS_FILTER_ID)
  const picked = columnFilters.find((filter) => filter.id === LEAD_SAP_STATUS_FILTER_ID)?.value
  const rules = Array.isArray(picked) ? picked.map((value) => LEAD_SAP_STATUS_WHERE[value]).filter(Boolean) : []

  const sapStatusWhere: Prisma.LeadWhereInput | null = rules.length > 0 ? { OR: rules } : null

  return { otherFilters, sapStatusWhere }
}

type ConvertLeadSource = Pick<
  Lead,
  | 'code'
  | 'name'
  | 'contactName'
  | 'contactPosition'
  | 'tel1'
  | 'tel2'
  | 'mobilePhone'
  | 'email'
  | 'website'
  | 'addressName'
  | 'street'
  | 'block'
  | 'city'
  | 'state'
  | 'zipCode'
  | 'country'
  | 'salesPersonCode'
>

//* the convert dialog starts from the lead, the user edits it before sending
export function toConvertLeadFormValues(lead: ConvertLeadSource): ConvertLeadForm {
  const hasAddress = [lead.addressName, lead.street, lead.block, lead.city, lead.state, lead.zipCode, lead.country].some(Boolean)

  return {
    leadCode: lead.code,
    CardName: lead.name,
    GroupCode: 0,
    Currency: '',
    FederalTaxID: '',
    CompanyPrivate: 'cCompany',
    SalesPersonCode: lead.salesPersonCode ?? NO_SALES_EMPLOYEE_CODE,
    Phone1: lead.tel1 ?? '',
    Phone2: lead.tel2 ?? '',
    Cellular: lead.mobilePhone ?? '',
    EmailAddress: lead.email ?? '',
    Website: lead.website ?? '',
    hasAddress,
    address: {
      AddressName: lead.addressName || (hasAddress ? DEFAULT_LEAD_ADDRESS_NAME : ''),
      Street: lead.street ?? '',
      Block: lead.block ?? '',
      City: lead.city ?? '',
      ZipCode: lead.zipCode ?? '',
      Country: lead.country ?? '',
      State: lead.state ?? ''
    },
    hasContact: !!lead.contactName,
    contact: {
      Name: lead.contactName ?? '',
      Position: lead.contactPosition ?? '',
      E_Mail: lead.email ?? '',
      Phone1: lead.tel1 ?? '',
      MobilePhone: lead.mobilePhone ?? ''
    }
  }
}

//* dialog values to the patch that turns the sap lead into a customer
export function toConvertLeadBody(form: ConvertLeadForm): SapBusinessPartnerBody {
  const addressName = form.hasAddress ? toNullable(form.address.AddressName) : null
  const contactName = form.hasContact ? toNullable(form.contact.Name) : null

  return {
    CardType: 'cCustomer',
    CardName: form.CardName,
    GroupCode: form.GroupCode,
    Currency: toNullable(form.Currency),
    FederalTaxID: toNullable(form.FederalTaxID),
    CompanyPrivate: form.CompanyPrivate,
    ...(form.SalesPersonCode !== NO_SALES_EMPLOYEE_CODE && { SalesPersonCode: form.SalesPersonCode }),
    Phone1: toNullable(form.Phone1),
    Phone2: toNullable(form.Phone2),
    Cellular: toNullable(form.Cellular),
    EmailAddress: toNullable(form.EmailAddress),
    Website: toNullable(form.Website),
    Valid: 'tYES',
    Frozen: 'tNO',
    ...(addressName && {
      BilltoDefault: addressName,
      BPAddresses: [
        {
          AddressName: addressName,
          AddressType: 'bo_BillTo',
          Street: toNullable(form.address.Street),
          Block: toNullable(form.address.Block),
          City: toNullable(form.address.City),
          ZipCode: toNullable(form.address.ZipCode),
          Country: toNullable(form.address.Country),
          State: toNullable(form.address.State)
        }
      ]
    }),
    ...(contactName && {
      ContactPerson: contactName,
      ContactEmployees: [
        {
          Name: contactName,
          Position: toNullable(form.contact.Position),
          E_Mail: toNullable(form.contact.E_Mail),
          Phone1: toNullable(form.contact.Phone1),
          MobilePhone: toNullable(form.contact.MobilePhone),
          Active: 'tYES'
        }
      ]
    })
  }
}
