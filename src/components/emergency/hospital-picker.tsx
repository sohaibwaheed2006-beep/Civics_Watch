/** Choose one hospital. Used when the admin adds staff or moves a call. */
import React, { useId, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Hospital as HospitalIcon, Search } from 'lucide-react';
import { useDebounce } from '@/hooks/use-debounce';
import { EMERGENCY_KEY } from '@/hooks/use-emergency';
import { emergencyService } from '@/services/emergency-service';
import { plural } from '@/lib/formatters';
import { Hospital } from '@/types/emergency';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export interface HospitalPickerProps {
  value: Pick<Hospital, 'id' | 'name' | 'city'> | null;
  onChange: (hospital: Hospital | null) => void;
  /** Only hospitals with somebody who can answer. */
  connectedOnly?: boolean;
  error?: string;
}

/** Finds one of two thousand hospitals by typing. Administrators only. */
export const HospitalPicker: React.FC<HospitalPickerProps> = ({ value, onChange, connectedOnly, error }) => {
  const id = useId();
  const [text, setText] = useState('');
  const search = useDebounce(text.trim(), 300);
  const { data, isFetching, isError } = useQuery({
    queryKey: [EMERGENCY_KEY, 'hospitals', 'pick', search, connectedOnly],
    queryFn: () => emergencyService.getHospitals({ search, connected: connectedOnly || undefined, limit: 6 }),
    placeholderData: keepPreviousData,
    // Two thousand names say nothing until something is typed.
    enabled: !value && (connectedOnly || search.length >= 2),
  });

  if (value) {
    return (
      <div>
        <p className="mb-1.5 text-sm font-medium text-slate-700">Hospital</p>
        <div className="flex items-center gap-3 rounded-xl border border-teal-300 bg-teal-50 p-3">
          <HospitalIcon className="h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-sm">
            <span className="block break-words font-semibold text-slate-900">{value.name}</span>
            {value.city && <span className="block text-xs text-slate-500">{value.city}</span>}
          </span>
          <Button variant="outline" size="sm" onClick={() => onChange(null)}>Change</Button>
        </div>
      </div>
    );
  }

  const hospitals = data?.data ?? [];
  return (
    <div>
      <Input
        id={id}
        type="search"
        label="Hospital"
        required
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoComplete="off"
        placeholder="Type the name or the city"
        leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
        error={error}
      />
      <div aria-live="polite" aria-busy={isFetching} className="mt-2 text-xs text-slate-500">
        {isError ? (
          <p>The hospitals did not load. Try again.</p>
        ) : hospitals.length > 0 ? (
          <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {hospitals.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => onChange(h)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-slate-50 focus-visible:ring-inset focus-visible:ring-offset-0"
                >
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-medium text-slate-900">{h.name}</span>
                    {h.city && <span className="block">{h.city}</span>}
                  </span>
                  {h.staffCount > 0 && <span className="shrink-0">{plural(h.staffCount, 'account')}</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          data && !isFetching && (
            <p>{connectedOnly && !search ? 'No hospital has staff accounts yet.' : 'No hospital matches.'}</p>
          )
        )}
      </div>
    </div>
  );
};
