import { useQuery } from '@tanstack/react-query'
import { getProfile } from '../../lib/account-api'
import { useSession } from './session'

export function useProfile() {
  const token = useSession((state) => state.token)
  const generation = useSession((state) => state.generation)
  return useQuery({
    queryKey: ['private', 'profile', generation],
    queryFn: ({ signal }) => getProfile(token!, signal),
    enabled: !!token,
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    gcTime: 0,
  })
}
