import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type {
  Adherence,
  DoseLog,
  ForecastRow,
  Medication,
  MedicationDetail,
  MedicationInput,
  Schedule,
  ScheduleInput,
  Slot,
  TodayView,
  User,
} from './types';

export const keys = {
  me: ['me'] as const,
  today: (date?: string) => ['today', date ?? 'now'] as const,
  medications: (archived: boolean) => ['medications', { archived }] as const,
  medication: (id: string) => ['medication', id] as const,
  adherence: (days: number) => ['adherence', days] as const,
  doses: (from?: string, to?: string) => ['doses', from, to] as const,
  forecast: ['forecast'] as const,
};

/** Anything that changes doses, stock or schedules makes these views stale. */
function useInvalidateAll() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      ['today', 'medications', 'medication', 'adherence', 'doses', 'forecast'].map((k) =>
        qc.invalidateQueries({ queryKey: [k] }),
      ),
    );
}

export const useMe = () =>
  useQuery({
    queryKey: keys.me,
    queryFn: async () => (await api<{ user: User | null }>('/auth/session')).user,
    retry: false,
    staleTime: 5 * 60_000,
  });

export const useToday = (date?: string) =>
  useQuery({
    queryKey: keys.today(date),
    queryFn: () => api<TodayView>(`/today${date ? `?date=${date}` : ''}`),
    refetchInterval: 60_000, // statuses move from upcoming → due → missed with the clock
  });

export const useMedications = (archived = false) =>
  useQuery({
    queryKey: keys.medications(archived),
    queryFn: () => api<Medication[]>(`/medications${archived ? '?includeArchived=true' : ''}`),
  });

export const useMedication = (id: string) =>
  useQuery({
    queryKey: keys.medication(id),
    queryFn: () => api<MedicationDetail>(`/medications/${id}`),
  });

export const useAdherence = (days: number) =>
  useQuery({
    queryKey: keys.adherence(days),
    queryFn: () => api<Adherence>(`/insights/adherence?days=${days}`),
  });

export const useDoseHistory = (from?: string, to?: string) =>
  useQuery({
    queryKey: keys.doses(from, to),
    queryFn: () => {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      params.set('limit', '100');
      return api<DoseLog[]>(`/doses?${params}`);
    },
  });

export const useForecast = () =>
  useQuery({ queryKey: keys.forecast, queryFn: () => api<ForecastRow[]>('/refills/forecast') });

export function useSlotAction() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (body: {
      scheduleId: string;
      scheduledFor: string;
      action: 'take' | 'skip' | 'undo';
      note?: string;
    }) => api<Slot>('/doses/slot', { method: 'POST', body }),
    onSettled: invalidate,
  });
}

export function useLogAsNeeded() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (body: { scheduleId: string; takenAt?: string; amount?: number; note?: string }) =>
      api<DoseLog>('/doses/as-needed', { method: 'POST', body }),
    onSettled: invalidate,
  });
}

export function useDeleteDose() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/doses/${id}`, { method: 'DELETE' }),
    onSettled: invalidate,
  });
}

export function useCreateMedication() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (body: MedicationInput) =>
      api<MedicationDetail>('/medications', { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useUpdateMedication(id: string) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (body: Partial<MedicationInput>) =>
      api<MedicationDetail>(`/medications/${id}`, { method: 'PATCH', body }),
    onSuccess: invalidate,
  });
}

export function useMedicationAction(id: string) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (action: 'archive' | 'restore' | 'delete'): Promise<MedicationDetail | void> =>
      action === 'delete'
        ? api<void>(`/medications/${id}`, { method: 'DELETE' })
        : api<MedicationDetail>(`/medications/${id}/${action}`, { method: 'POST' }),
    onSuccess: invalidate,
  });
}

export function useSaveSchedule(medicationId: string) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ schedule, input }: { schedule?: Schedule; input: ScheduleInput }) => {
      if (!schedule)
        return api<Schedule>(`/medications/${medicationId}/schedules`, {
          method: 'POST',
          body: input,
        });
      if (schedule.hasHistory)
        return api<Schedule>(`/schedules/${schedule.id}/replace`, { method: 'POST', body: input });
      return api<Schedule>(`/schedules/${schedule.id}`, { method: 'PATCH', body: input });
    },
    onSuccess: invalidate,
  });
}

export function useScheduleAction() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'end' | 'delete' }) =>
      action === 'end'
        ? api<unknown>(`/schedules/${id}/end`, { method: 'POST' })
        : api<void>(`/schedules/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export function useAddRefill(medicationId: string) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (body: { quantity: number; refilledOn?: string; note?: string }) =>
      api<unknown>(`/medications/${medicationId}/refills`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useDeleteRefill() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/refills/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (body: Partial<Pick<User, 'displayName' | 'timezone' | 'graceMinutes'>>) =>
      api<User>('/auth/me', { method: 'PATCH', body }),
    onSuccess: (user) => {
      qc.setQueryData(keys.me, user);
      void invalidate();
    },
  });
}

export function useAuth() {
  const qc = useQueryClient();
  const onAuthed = (data: { user: User }) => {
    qc.clear();
    qc.setQueryData(keys.me, data.user);
  };
  const login = useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      api<{ user: User }>('/auth/login', { method: 'POST', body }),
    onSuccess: onAuthed,
  });
  const register = useMutation({
    mutationFn: (body: {
      email: string;
      password: string;
      displayName: string;
      timezone: string;
    }) => api<{ user: User }>('/auth/register', { method: 'POST', body }),
    onSuccess: onAuthed,
  });
  const logout = useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      qc.clear();
      qc.setQueryData(keys.me, null);
    },
  });
  return { login, register, logout };
}
