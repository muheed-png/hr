import dayjs from 'dayjs'

// ─────────────────────────────────────────────────────────────
// UAE Federal Decree-Law No. 33 of 2021 — Calculation Helpers
// ─────────────────────────────────────────────────────────────

export interface GratuityResult {
  yearsOfService: number
  daysFor1To5Years: number
  daysForAbove5Years: number
  totalDays: number
  dailyRate: number
  totalAmount: number
}

/**
 * Calculate EOSB Gratuity as per UAE Law 33/2021
 * - First 5 years: 21 working days per year
 * - Above 5 years: 30 working days per year
 * - Daily rate = Basic Salary / 30
 * - For resignation < 1 year: no gratuity
 * - For resignation 1–3 years: 1/3 of entitlement
 * - For resignation 3–5 years: 2/3 of entitlement
 * - For resignation > 5 years: full entitlement
 */
export function calculateGratuity(
  basicSalary: number,
  dateOfJoining: string,
  endDate: string,
  terminationType: 'TERMINATION' | 'RESIGNATION' | 'MUTUAL'
): GratuityResult {
  const joinDate = dayjs(dateOfJoining)
  const end = dayjs(endDate)
  const totalYears = end.diff(joinDate, 'day') / 365.25

  if (totalYears < 1 && terminationType === 'RESIGNATION') {
    return { yearsOfService: totalYears, daysFor1To5Years: 0, daysForAbove5Years: 0, totalDays: 0, dailyRate: 0, totalAmount: 0 }
  }

  const dailyRate = basicSalary / 30

  let daysFor1To5 = 0
  let daysForAbove5 = 0

  if (totalYears <= 5) {
    daysFor1To5 = 21 * Math.min(totalYears, 5)
    daysForAbove5 = 0
  } else {
    daysFor1To5 = 21 * 5   // 5 years × 21 days
    daysForAbove5 = 30 * (totalYears - 5)
  }

  let totalDays = daysFor1To5 + daysForAbove5

  // Apply resignation reduction
  if (terminationType === 'RESIGNATION') {
    if (totalYears >= 1 && totalYears < 3) {
      totalDays = totalDays * (1 / 3)
    } else if (totalYears >= 3 && totalYears < 5) {
      totalDays = totalDays * (2 / 3)
    }
    // >= 5 years resignation: full entitlement
  }

  const totalAmount = round2(totalDays * dailyRate)

  return {
    yearsOfService: round2(totalYears),
    daysFor1To5Years: round2(daysFor1To5),
    daysForAbove5Years: round2(daysForAbove5),
    totalDays: round2(totalDays),
    dailyRate: round2(dailyRate),
    totalAmount
  }
}

/**
 * Calculate leave accrual per UAE Law 33/2021
 * - During probation: can take leave but counted from joining
 * - First year (after probation): 2 days/month accrual
 * - After 1 year: 2.5 days/month (30 days/year)
 */
export function calculateLeaveAccrual(
  dateOfJoining: string,
  asOfDate: string
): { totalAccrued: number; accrualRatePerMonth: number; monthsOfService: number } {
  const join = dayjs(dateOfJoining)
  const asOf = dayjs(asOfDate)
  const monthsOfService = asOf.diff(join, 'month', true)

  let totalAccrued = 0
  const accrualRatePerMonth = monthsOfService >= 12 ? 2.5 : 2

  if (monthsOfService < 6) {
    // No entitlement before 6 months of service
    totalAccrued = 0
  } else if (monthsOfService < 12) {
    // 2 days/month for 6–12 months
    totalAccrued = (monthsOfService - 6) * 2
  } else {
    // 30 days per year (2.5/month) for full year
    totalAccrued = monthsOfService * 2.5
  }

  return {
    totalAccrued: round2(totalAccrued),
    accrualRatePerMonth,
    monthsOfService: round2(monthsOfService)
  }
}

/**
 * Calculate sick leave deduction as per UAE Law
 * - Days 1–15:  No deduction (100% pay)
 * - Days 16–45: 50% deduction per day
 * - Days 46+:   Full deduction per day (unpaid)
 */
export function calculateSickLeaveDeduction(
  dailyRate: number,
  sickDaysThisMonth: number,
  cumulativeSickDaysThisYear: number
): { deductionAmount: number; daysAt100: number; daysAt50: number; daysUnpaid: number } {
  const prevDays = cumulativeSickDaysThisYear - sickDaysThisMonth

  let deductionAmount = 0
  let daysAt100 = 0
  let daysAt50 = 0
  let daysUnpaid = 0

  for (let i = 0; i < sickDaysThisMonth; i++) {
    const dayNumber = prevDays + i + 1 // Cumulative sick day number
    if (dayNumber <= 15) {
      daysAt100++
      // No deduction
    } else if (dayNumber <= 45) {
      daysAt50++
      deductionAmount += dailyRate * 0.5
    } else {
      daysUnpaid++
      deductionAmount += dailyRate
    }
  }

  return {
    deductionAmount: round2(deductionAmount),
    daysAt100,
    daysAt50,
    daysUnpaid
  }
}

/**
 * Calculate overtime amount as per UAE Law
 * - Normal OT (weekdays beyond shift hours): Basic Hourly Rate × 1.25
 * - Night/Holiday OT: Basic Hourly Rate × 1.5
 * - Hourly rate = Basic Salary / 26 / 8 (based on 26 working days, 8 hours/day)
 */
export function calculateOvertimeAmount(
  basicSalary: number,
  normalOtHours: number,
  holidayOtHours: number
): { normalOtAmount: number; holidayOtAmount: number; totalOtAmount: number; hourlyRate: number } {
  const hourlyRate = basicSalary / 26 / 8
  const normalOtAmount = round2(normalOtHours * hourlyRate * 1.25)
  const holidayOtAmount = round2(holidayOtHours * hourlyRate * 1.5)

  return {
    hourlyRate: round2(hourlyRate),
    normalOtAmount,
    holidayOtAmount,
    totalOtAmount: round2(normalOtAmount + holidayOtAmount)
  }
}

/**
 * Calculate daily rate based on clinic policy
 */
export function getDailyRate(
  basicSalary: number,
  grossSalary: number,
  policy: 'BASIC' | 'GROSS'
): number {
  return round2((policy === 'GROSS' ? grossSalary : basicSalary) / 30)
}

/**
 * Calculate leave salary (encashment / leave period)
 * UAE Law: Leave salary = daily rate × leave days
 * Daily rate base depends on clinic policy
 */
export function calculateLeaveSalary(
  basicSalary: number,
  housingAllowance: number,
  grossSalary: number,
  leaveDays: number,
  base: 'BASIC' | 'BASIC_HOUSING' | 'GROSS'
): number {
  let baseAmount: number
  switch (base) {
    case 'GROSS':
      baseAmount = grossSalary
      break
    case 'BASIC_HOUSING':
      baseAmount = basicSalary + housingAllowance
      break
    default:
      baseAmount = basicSalary
  }
  return round2((baseAmount / 30) * leaveDays)
}

/**
 * Get document expiry status colour category
 */
export function getExpiryStatus(expiryDate: string | null | undefined): 'EXPIRED' | 'CRITICAL' | 'WARNING' | 'CAUTION' | 'OK' | 'NA' {
  if (!expiryDate) return 'NA'
  const today = dayjs()
  const expiry = dayjs(expiryDate)
  const daysUntilExpiry = expiry.diff(today, 'day')

  if (daysUntilExpiry < 0) return 'EXPIRED'
  if (daysUntilExpiry <= 30) return 'CRITICAL'
  if (daysUntilExpiry <= 60) return 'WARNING'
  if (daysUntilExpiry <= 90) return 'CAUTION'
  return 'OK'
}

/**
 * Get years of service as formatted string
 */
export function formatYearsOfService(dateOfJoining: string, endDate?: string): string {
  const from = dayjs(dateOfJoining)
  const to = endDate ? dayjs(endDate) : dayjs()
  const years = to.diff(from, 'year')
  const months = to.diff(from.add(years, 'year'), 'month')
  return years > 0 ? `${years}y ${months}m` : `${months}m`
}

/**
 * Check if a date is a weekend (configurable)
 * weekendDays: ['5'] = Friday only, ['5','6'] = Fri+Sat, ['6','0'] = Sat+Sun
 * dayjs().day(): 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
 */
export function isWeekend(date: string, weekendDays: string[]): boolean {
  const dayOfWeek = dayjs(date).day().toString()
  return weekendDays.includes(dayOfWeek)
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function formatAED(amount: number): string {
  return new Intl.NumberFormat('en-AE', { style: 'currency', currency: 'AED', minimumFractionDigits: 2 }).format(amount)
}
