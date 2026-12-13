import { z } from 'zod'

export const shippingSchema = z.object({
  recipient: z.string().trim().min(1, 'Ingresá el destinatario.').max(200),
  line1: z.string().trim().min(1, 'Ingresá la calle y altura.').max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(1, 'Ingresá la ciudad.').max(100),
  province: z.string().trim().min(1, 'Ingresá la provincia.').max(100),
  postal_code: z.string().trim().min(1, 'Ingresá el código postal.').max(20),
  country: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, 'Usá dos letras, por ejemplo AR.')
    .transform((value) => value.toUpperCase()),
})
export type ShippingValues = z.infer<typeof shippingSchema>
export const checkoutPayloadSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            product: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
            quantity: z.number().int().min(1).max(10000),
          })
          .strict(),
      )
      .min(1)
      .max(100),
    shipping_address: shippingSchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      new Set(data.items.map((item) => item.product)).size ===
      data.items.length,
    { message: 'No se admiten líneas duplicadas en este intento.' },
  )
