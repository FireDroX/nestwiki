import { describe, expect, it } from 'vitest'
import { zodResolver } from '@hookform/resolvers/zod'
import type { TFunction } from 'i18next'
import { createLoginSchema, createRegisterSchema } from './auth.schema'

const t = ((key: string) => key) as unknown as TFunction

async function resolveErrors(schema: ReturnType<typeof createLoginSchema> | ReturnType<typeof createRegisterSchema>, values: Record<string, string>) {
  const result = await zodResolver(schema as never)(values as never, undefined, {
    fields: {},
    shouldUseNativeValidation: false,
  })
  return result.errors as Record<string, { message?: string }>
}

describe('zodResolver with auth schemas', () => {
  it('reports the login messages for empty input', async () => {
    const errors = await resolveErrors(createLoginSchema(t), { email: '', password: '' })
    expect(errors.email?.message).toBe('auth.validation.emailInvalid')
    expect(errors.password?.message).toBe('auth.validation.passwordRequired')
  })

  it('reports an invalid e-mail and a too short password on registration', async () => {
    const errors = await resolveErrors(createRegisterSchema(t), {
      email: 'not-an-email',
      password: 'abc',
      displayName: 'A',
    })
    expect(errors.email?.message).toBe('auth.validation.emailInvalid')
    expect(errors.password?.message).toBe('auth.validation.passwordMinLength')
    expect(errors.displayName?.message).toBe('auth.validation.displayNameMinLength')
  })

  it('returns values and no errors for valid input', async () => {
    const result = await zodResolver(createLoginSchema(t) as never)(
      { email: 'a@b.co', password: 'x' } as never,
      undefined,
      { fields: {}, shouldUseNativeValidation: false },
    )
    expect(result.errors).toEqual({})
  })
})
