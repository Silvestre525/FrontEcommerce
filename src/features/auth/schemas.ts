import { z } from 'zod'

const username = z
  .string()
  .trim()
  .min(1, 'Ingresá un nombre de usuario.')
  .max(150, 'Usá hasta 150 caracteres.')
  .regex(/^[\p{L}\p{N}_@.+-]+$/u, 'Usá letras, números o @ . + - _.')
const newPassword = z
  .string()
  .min(8, 'Usá al menos 8 caracteres.')
  .max(4096, 'La contraseña es demasiado larga.')
export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Ingresá tu usuario.').max(150),
  password: z.string().min(1, 'Ingresá tu contraseña.').max(4096),
})
export type LoginValues = z.infer<typeof loginSchema>
export const registrationSchema = z
  .object({
    username,
    email: z
      .email('Ingresá un correo válido.')
      .max(254)
      .transform((value) => value.toLowerCase()),
    password: newPassword,
    confirmation: z.string().min(1, 'Repetí la contraseña.'),
    name: z.string().trim().min(1, 'Ingresá tu nombre.').max(150),
    last_name: z.string().trim().min(1, 'Ingresá tu apellido.').max(150),
    dni: z.string().trim().min(1, 'Ingresá tu documento.').max(40),
    country: z.string().regex(/^[1-9]\d*$/, 'Elegí un país.'),
    province: z.string().regex(/^[1-9]\d*$/, 'Elegí una provincia.'),
    city: z.string().regex(/^[1-9]\d*$/, 'Elegí una ciudad.'),
  })
  .refine((data) => data.password === data.confirmation, {
    path: ['confirmation'],
    message: 'Las contraseñas no coinciden.',
  })
export type RegistrationValues = z.infer<typeof registrationSchema>
export const emailSchema = z.object({
  email: z.email('Ingresá un correo válido.').max(254),
})
export const passwordSchema = z
  .object({
    new_password: newPassword,
    confirmation: z.string().min(1, 'Repetí la contraseña.'),
  })
  .refine((data) => data.new_password === data.confirmation, {
    path: ['confirmation'],
    message: 'Las contraseñas no coinciden.',
  })
export type PasswordValues = z.infer<typeof passwordSchema>
