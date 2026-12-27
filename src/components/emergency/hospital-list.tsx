/**
 * The hospitals near a place, with distance, phone number, directions and
 * whether they answer an SOS here.
 */
import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, Navigation, Phone, Siren } from 'lucide-react';
import { formatDistance, telHref } from '@/lib/emergency';
import { directionsUrl } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { NearHospital } from '@/types/emergency';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClasses } from '@/components/ui/button';

export interface HospitalListProps {
  hospitals: NearHospital[];
  chosenId?: number;
  /** Offers to send the SOS to a hospital that answers here. */
  onChoose?: (hospital: NearHospital) => void;
}

const AT_FIRST = 6;

/** Hospitals nearest first, each with the ways to reach it. */
export const HospitalList: React.FC<HospitalListProps> = ({ hospitals, chosenId, onChoose }) => {
  const [showAll, setShowAll] = useState(false);
  // One that answers here is never hidden behind the button.
  const shown = hospitals.filter((h, i) => showAll || i < AT_FIRST || h.answersHere);
  const hidden = hospitals.length - shown.length;
  return (
    <>
    <ul className="divide-y divide-slate-100">
      {shown.map((h) => {
        const chosen = h.id === chosenId;
        return (
          <li key={h.id} className="py-3.5 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold leading-snug text-slate-900">{h.name}</p>
                {(h.address || h.city) && (
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{h.address ?? h.city}</p>
                )}
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-600">
                {formatDistance(h.distanceKm)}
              </span>
            </div>
            {h.answersHere && (
              <Badge variant="success" size="sm" className="mt-2">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Answers SOS here
              </Badge>
            )}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {h.phone ? (
                <a href={telHref(h.phone)} className={buttonClasses('outline', 'sm')} aria-label={`Call ${h.name}`}>
                  <Phone className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                  {h.phone}
                </a>
              ) : (
                <span className="text-xs text-slate-500">No phone number known</span>
              )}
              <a
                href={directionsUrl(h.latitude, h.longitude)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Directions to ${h.name}`}
                className={buttonClasses('outline', 'sm')}
              >
                <Navigation className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                Directions
              </a>
              {onChoose && h.answersHere && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onChoose(h)}
                  aria-pressed={chosen}
                  className={cn(chosen && 'border-rose-300 bg-rose-50 text-rose-700')}
                  leftIcon={<Siren className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />}
                >
                  {chosen ? 'Chosen for your SOS' : 'Send my SOS here'}
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
    {hidden > 0 && (
      <Button
        variant="ghost"
        size="sm"
        className="mt-3 w-full"
        onClick={() => setShowAll(true)}
        rightIcon={<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
      >
        Show {hidden} more
      </Button>
    )}
    </>
  );
};

/** OpenStreetMap asks to be named wherever its hospitals are shown. */
export const HospitalCredit: React.FC = () => (
  <p className="mt-4 border-t border-slate-100 pt-3 text-2xs text-slate-500">
    Hospital list ©{' '}
    <a
      href="https://www.openstreetmap.org/copyright"
      target="_blank"
      rel="noopener noreferrer"
      className="rounded underline underline-offset-2 hover:text-slate-700"
    >
      OpenStreetMap contributors
    </a>
    . A number or an address can be out of date.
  </p>
);
