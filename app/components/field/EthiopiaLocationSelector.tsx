"use client";

import { useState } from "react";
import { ETHIOPIA_ADMINISTRATIVE_HIERARCHY } from "@/lib/ethiopiaAdministrativeHierarchy";

export type EthiopiaLocationValue = { region: string; zone: string; woreda: string; kebele: string };

export function EthiopiaLocationSelector({
  value,
  onChange,
}: {
  value?: Partial<EthiopiaLocationValue>;
  onChange: (value: EthiopiaLocationValue) => void;
}) {
  const [region, setRegion] = useState(value?.region || "");
  const [zone, setZone] = useState(value?.zone || "");
  const [woreda, setWoreda] = useState(value?.woreda || "");
  const [kebele, setKebele] = useState(value?.kebele || "");

  const regionData = ETHIOPIA_ADMINISTRATIVE_HIERARCHY.find((item) => item.name === region);
  const zoneData = regionData?.zones.find((item) => item.name === zone);
  const woredaData = zoneData?.woredas.find((item) => item.name === woreda);
  const zones = regionData?.zones || [];

  const emit = (next: Partial<EthiopiaLocationValue>) => {
    const result = { region: next.region ?? region, zone: next.zone ?? zone, woreda: next.woreda ?? woreda, kebele: next.kebele ?? kebele };
    onChange(result);
  };

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {[
        { label: "Region", options: ETHIOPIA_ADMINISTRATIVE_HIERARCHY.map((item) => item.name), value: region, set: (next: string) => { setRegion(next); setZone(""); setWoreda(""); setKebele(""); emit({ region: next, zone: "", woreda: "", kebele: "" }); } },
        { label: "Zone", options: zones.map((item) => item.name), value: zone, set: (next: string) => { setZone(next); setWoreda(""); setKebele(""); emit({ zone: next, woreda: "", kebele: "" }); } },
        { label: "Woreda", options: zoneData?.woredas.map((item) => item.name) || [], value: woreda, set: (next: string) => { setWoreda(next); setKebele(""); emit({ woreda: next, kebele: "" }); } },
        { label: "Kebele", options: woredaData?.kebeles.map((item) => item.name) || [], value: kebele, set: (next: string) => { setKebele(next); emit({ kebele: next }); } },
      ].map((field) => (
        <label key={field.label} className="text-xs font-medium text-foreground">
          {field.label}
          <select value={field.value} onChange={(event) => field.set(event.target.value)} className="mt-1 h-9 w-full rounded-md border border-border bg-background px-2 text-sm">
            <option value="">Select {field.label}</option>
            {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}
