import { BusinessPartnerForm } from '@/schema/business-partner'
import { SapBusinessPartner, SapBusinessPartnerBody } from '@/types/sap'
import { NO_SALES_EMPLOYEE_CODE } from '@/constants/business-partner'
import { fromYesNo, toNullable, toYesNo } from '@/lib/sap/utils'

//* sap keeps active as two flags, a bp is active when valid and not frozen
export function isBusinessPartnerActive(bp: Pick<SapBusinessPartner, 'Valid' | 'Frozen'>) {
  return fromYesNo(bp.Valid) && bp.Frozen !== 'tYES'
}

export type BpStatusFields = Pick<
  SapBusinessPartner,
  'Valid' | 'Frozen' | 'ValidFrom' | 'ValidTo' | 'ValidRemarks' | 'FrozenFrom' | 'FrozenTo' | 'FrozenRemarks'
>

export type BpStatus = { isActive: boolean; label: 'Active' | 'Inactive'; detail: string | null; remarks: string | null }

//* sap dates come as 'yyyy-MM-dd' or with a time
const toDay = (value?: string | null) => (value ? value.slice(0, 10) : null)

const isWithin = (day: string, from: string | null, to: string | null) => (!from || day >= from) && (!to || day <= to)

const toRange = (from: string | null, to: string | null) => (from && to ? `${from} to ${to}` : from ? `from ${from}` : `until ${to}`)

//* sap's active, inactive or advanced status on a day, advanced adds date ranges to either flag
export function getBpStatus(bp: BpStatusFields, onDay: string): BpStatus {
  const validFrom = toDay(bp.ValidFrom)
  const validTo = toDay(bp.ValidTo)
  const frozenFrom = toDay(bp.FrozenFrom)
  const frozenTo = toDay(bp.FrozenTo)

  const isValid = bp.Valid === 'tYES'
  const isFrozen = bp.Frozen === 'tYES'

  const isActive = isValid && isWithin(onDay, validFrom, validTo) && !(isFrozen && isWithin(onDay, frozenFrom, frozenTo))

  const ranges = [
    isValid && (validFrom || validTo) ? `Active ${toRange(validFrom, validTo)}` : null,
    isFrozen && (frozenFrom || frozenTo) ? `Inactive ${toRange(frozenFrom, frozenTo)}` : null
  ].filter(Boolean)

  const remarks = (isActive ? bp.ValidRemarks : bp.FrozenRemarks)?.trim() || null

  return { isActive, label: isActive ? 'Active' : 'Inactive', detail: ranges.length > 0 ? ranges.join(', ') : null, remarks }
}

//* form values to the service layer body
export function toBusinessPartnerBody(form: BusinessPartnerForm): SapBusinessPartnerBody {
  return {
    CardType: form.CardType,
    CardName: form.CardName,
    GroupCode: form.GroupCode,
    Currency: toNullable(form.Currency),
    FederalTaxID: toNullable(form.FederalTaxID),
    CompanyPrivate: form.CompanyPrivate,
    SalesPersonCode: form.SalesPersonCode,
    Phone1: toNullable(form.Phone1),
    Phone2: toNullable(form.Phone2),
    Cellular: toNullable(form.Cellular),
    EmailAddress: toNullable(form.EmailAddress),
    Website: toNullable(form.Website),
    BilltoDefault: toNullable(form.BilltoDefault),
    ShipToDefault: toNullable(form.ShipToDefault),
    ContactPerson: toNullable(form.ContactPerson),
    Valid: toYesNo(form.isActive),
    Frozen: toYesNo(!form.isActive),
    BPAddresses: form.BPAddresses.map((address) => ({
      AddressName: address.AddressName,
      AddressName2: toNullable(address.AddressName2),
      AddressName3: toNullable(address.AddressName3),
      AddressType: address.AddressType,
      Street: toNullable(address.Street),
      City: toNullable(address.City),
      ZipCode: toNullable(address.ZipCode),
      Country: toNullable(address.Country),
      State: toNullable(address.State)
    })),
    //! send InternalCode on existing rows, without it sap replaces them and refuses one a document uses
    ContactEmployees: form.ContactEmployees.map((contact) => ({
      ...(contact.InternalCode != null && { InternalCode: contact.InternalCode }),
      Name: contact.Name,
      Title: toNullable(contact.Title),
      Position: toNullable(contact.Position),
      E_Mail: toNullable(contact.E_Mail),
      Address: toNullable(contact.Address),
      Phone1: toNullable(contact.Phone1),
      Phone2: toNullable(contact.Phone2),
      MobilePhone: toNullable(contact.MobilePhone),
      Active: toYesNo(contact.Active)
    }))
  }
}

//* a service layer record to form values, null text becomes '' for the inputs
export function toBusinessPartnerFormValues(bp: SapBusinessPartner): BusinessPartnerForm {
  return {
    CardCode: bp.CardCode,
    CardType: bp.CardType === 'cLid' ? 'cCustomer' : bp.CardType, //* sap leads 404 before reaching the form
    CardName: bp.CardName,
    GroupCode: bp.GroupCode,
    Currency: bp.Currency ?? '',
    FederalTaxID: bp.FederalTaxID ?? '',
    CompanyPrivate: bp.CompanyPrivate ?? 'cCompany',
    SalesPersonCode: bp.SalesPersonCode ?? NO_SALES_EMPLOYEE_CODE,
    Phone1: bp.Phone1 ?? '',
    Phone2: bp.Phone2 ?? '',
    Cellular: bp.Cellular ?? '',
    EmailAddress: bp.EmailAddress ?? '',
    Website: bp.Website ?? '',
    BilltoDefault: bp.BilltoDefault ?? '',
    ShipToDefault: bp.ShipToDefault ?? '',
    ContactPerson: bp.ContactPerson ?? '',
    isActive: isBusinessPartnerActive(bp),
    BPAddresses: (bp.BPAddresses ?? []).map((address) => ({
      AddressName: address.AddressName,
      AddressName2: address.AddressName2 ?? '',
      AddressName3: address.AddressName3 ?? '',
      AddressType: address.AddressType,
      Street: address.Street ?? '',
      City: address.City ?? '',
      ZipCode: address.ZipCode ?? '',
      Country: address.Country ?? '',
      State: address.State ?? ''
    })),
    ContactEmployees: (bp.ContactEmployees ?? []).map((contact) => ({
      InternalCode: contact.InternalCode ?? null,
      Name: contact.Name,
      Title: contact.Title ?? '',
      Position: contact.Position ?? '',
      E_Mail: contact.E_Mail ?? '',
      Address: contact.Address ?? '',
      Phone1: contact.Phone1 ?? '',
      Phone2: contact.Phone2 ?? '',
      MobilePhone: contact.MobilePhone ?? '',
      Active: fromYesNo(contact.Active)
    }))
  }
}
