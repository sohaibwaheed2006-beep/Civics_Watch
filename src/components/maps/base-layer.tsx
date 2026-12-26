import React from 'react';
import { AttributionControl, TileLayer } from 'react-leaflet';

/** Street map tiles and the credit OpenStreetMap asks for. Shared by every map. */
export const BaseLayer: React.FC = () => (
  <>
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    />
    <AttributionControl prefix={false} />
  </>
);
