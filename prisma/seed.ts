import 'dotenv/config'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { PrismaClient } from '@/prisma/generated/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { betterAuth } from 'better-auth'

import { logger } from '@/lib/logger'
import { DEFAULT_PERMISSIONS } from '@/constants/permission'
import { DEFAULT_ROLES } from '@/constants/role'
import { DEFAULT_REF_COMMONS, DEFAULT_REF_LEAD_STAGES, DEFAULT_REF_OPPORTUNITY_STAGES, REF_COMMON_MODELS } from '@/constants/references'
import { RefCommonDelegate } from '@/types/references'
import { dash } from 'radash'

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
const db = new PrismaClient({ adapter })

const auth = betterAuth({
  emailAndPassword: { enabled: true, autoSignIn: false },
  database: prismaAdapter(db, { provider: 'postgresql' }),
  user: {
    additionalFields: {
      code: { type: 'number', required: false, defaultValue: undefined },
      fname: { type: 'string', required: true },
      lname: { type: 'string', required: true },
      mname: { type: 'string', required: false, defaultValue: undefined },
      suffix: { type: 'string', required: false, defaultValue: undefined },
      username: { type: 'string', required: true },
      roleCode: { type: 'number', required: true },
      isActive: { type: 'boolean', required: false, defaultValue: true },
      lastSignin: { type: 'date', required: false, defaultValue: undefined },
      isSystem: { type: 'boolean', required: false, defaultValue: false },
      isDefaultPasswordChanged: { type: 'boolean', required: false, defaultValue: false }
    }
  },
  session: { modelName: 'authSession' }
})

async function main() {
  try {
    logger.info('Database seeding...')

    //* reset code sequence
    logger.info('Reset code sequence..')
    await Promise.all([
      db.$executeRaw`ALTER SEQUENCE "User_code_seq" RESTART WITH 1`,
      db.$executeRaw`ALTER SEQUENCE "Role_code_seq" RESTART WITH 1`
    ])

    //* create default permissions
    logger.info('Create default permissions...')
    await db.permission.createMany({ data: DEFAULT_PERMISSIONS })

    //* create default roles
    logger.info('Create default roles...')
    await db.role.createMany({ data: DEFAULT_ROLES })

    //* create admin user
    logger.info('Create admin user...')
    await auth.api.signUpEmail({
      body: {
        fname: 'System',
        lname: 'Admin',
        name: 'System Admin',
        email: 'admin@test.com',
        username: 'admin',
        roleCode: 1,
        password: 'admin123',
        isSystem: true,
        isDefaultPasswordChanged: true
      }
    })

    //* create default reference data
    logger.info('Create default reference data...')
    const SYSTEM_ADMIN_USER_CODE = 1

    for (const { key, data } of DEFAULT_REF_COMMONS) {
      if (data.length === 0) continue

      const model = db[REF_COMMON_MODELS[key]] as unknown as RefCommonDelegate

      logger.info(` Create ${dash(key).replace(/-/g, ' ').toLowerCase()} reference data...`)
      await model.createMany({
        data: data.map((refCommon) => ({ ...refCommon, createdBy: SYSTEM_ADMIN_USER_CODE, updatedBy: SYSTEM_ADMIN_USER_CODE }))
      })
    }

    //* uncommon references
    logger.info(' Create ref lead stage reference data...')
    await db.refLeadStage.createMany({
      data: DEFAULT_REF_LEAD_STAGES.map((stage) => ({
        ...stage,
        createdBy: SYSTEM_ADMIN_USER_CODE,
        updatedBy: SYSTEM_ADMIN_USER_CODE
      }))
    })

    logger.info(' Create ref opportunity stage reference data...')
    await db.refOpportunityStage.createMany({
      data: DEFAULT_REF_OPPORTUNITY_STAGES.map((stage) => ({
        ...stage,
        createdBy: SYSTEM_ADMIN_USER_CODE,
        updatedBy: SYSTEM_ADMIN_USER_CODE
      }))
    })

    logger.info('Database seeded successfully!')
  } catch (err: any) {
    logger.error(err, 'Database seeding failed!')
  }
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect())
