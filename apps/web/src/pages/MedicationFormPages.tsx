import { useNavigate, useParams } from 'react-router';
import { useCreateMedication, useMedication, useUpdateMedication } from '../api/hooks';
import { MedicationForm } from '../components/MedicationForm';
import { ErrorNotice, PageHeader, Spinner } from '../components/ui';

export function NewMedicationPage() {
  const navigate = useNavigate();
  const create = useCreateMedication();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add medication" subtitle="Details first, then how often you take it." />
      <MedicationForm
        withSchedule
        submitLabel="Save medication"
        pending={create.isPending}
        error={create.error}
        onSubmit={(input) =>
          create.mutate(input, { onSuccess: (m) => navigate(`/medications/${m.id}`) })
        }
        onCancel={() => navigate(-1)}
      />
    </div>
  );
}

export function EditMedicationPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data, isLoading, error } = useMedication(id);
  const update = useUpdateMedication(id);
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorNotice error={error} />;
  return (
    <div className="max-w-3xl">
      <PageHeader
        title={`Edit ${data.name}`}
        subtitle="Schedules are edited on the medication page."
      />
      <MedicationForm
        initial={data}
        submitLabel="Save changes"
        pending={update.isPending}
        error={update.error}
        onSubmit={({ schedule: _schedule, ...input }) =>
          update.mutate(input, { onSuccess: () => navigate(`/medications/${id}`) })
        }
        onCancel={() => navigate(`/medications/${id}`)}
      />
    </div>
  );
}
