/** Inside a map: a click or tap tells the page which place was chosen. */
import React from 'react';
import { useMapEvents } from 'react-leaflet';
import { roundCoordinate } from '@/lib/formatters';

export const PickOnClick: React.FC<{ onPick: (lat: number, lng: number) => void }> = ({ onPick }) => {
  useMapEvents({ click: (e) => onPick(roundCoordinate(e.latlng.lat), roundCoordinate(e.latlng.lng)) });
  return null;
};
