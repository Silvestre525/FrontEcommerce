import { useQuery } from '@tanstack/react-query'
import { getProductVariantOptions } from '../../lib/admin-api'

export function useVariantOptions(
  token: string | null,
  generation: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['private', 'management', generation, 'variant-options'],
    queryFn: ({ signal }) => getProductVariantOptions(token!, signal),
    enabled: !!token && enabled,
    retry: false,
    staleTime: 60_000,
    gcTime: 60_000,
  })
}
