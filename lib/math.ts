import {
  addDependencies,
  bignumberDependencies,
  create,
  divideDependencies,
  multiplyDependencies,
  roundDependencies,
  subtractDependencies,
  type BigNumber
} from 'mathjs'

//* decimal math for money, plain js floats drift, e.g. 0.1 + 0.2
//* create() pulls in only these functions, a plain mathjs import ships the whole library to the browser
const math = create({
  bignumberDependencies,
  addDependencies,
  subtractDependencies,
  multiplyDependencies,
  divideDependencies,
  roundDependencies
})

//* why wrappers and not math.* directly
//* form values can be blank, nan or infinity while typing, math.bignumber('') throws and nan spreads to every total
//* each wrapper cleans its inputs first, so callers pass raw form values safely
//* they also return BigNumber, mathjs types them as a loose MathType

type Value = number | string | BigNumber | null | undefined

//* blanks, nan and infinity count as 0
export function toDecimal(value: Value): BigNumber {
  if (value === null || value === undefined || value === '') return math.bignumber(0)
  if (typeof value === 'number' && !Number.isFinite(value)) return math.bignumber(0)

  try {
    const decimal = math.bignumber(value as any)
    return decimal.isFinite() ? decimal : math.bignumber(0)
  } catch {
    return math.bignumber(0)
  }
}

//* any count of values, math.add takes two
export function add(...values: Value[]) {
  return values.reduce<BigNumber>((sum, value) => math.add(sum, toDecimal(value)), math.bignumber(0))
}

export function subtract(a: Value, b: Value) {
  return math.subtract(toDecimal(a), toDecimal(b)) as BigNumber
}

//* any count of values, math.multiply takes two
export function multiply(...values: Value[]) {
  return values.reduce<BigNumber>((product, value) => math.multiply(product, toDecimal(value)) as BigNumber, math.bignumber(1))
}

//* dividing by 0 gives 0, math.divide gives infinity
export function divide(a: Value, b: Value) {
  const divisor = toDecimal(b)
  return divisor.isZero() ? math.bignumber(0) : (math.divide(toDecimal(a), divisor) as BigNumber)
}

//* half rounds away from zero, e.g. 0.125 to 0.13
export function round(value: Value, decimals = 2) {
  return math.round(toDecimal(value), decimals)
}

//* back to a plain number for the form and the sap body
export function toNumber(value: Value) {
  return toDecimal(value).toNumber()
}
