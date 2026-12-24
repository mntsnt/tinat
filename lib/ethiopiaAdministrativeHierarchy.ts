export type EthiopiaKebele = { name: string };
export type EthiopiaWoreda = { name: string; kebeles: EthiopiaKebele[] };
export type EthiopiaZone = { name: string; woredas: EthiopiaWoreda[] };
export type EthiopiaRegion = { name: string; zones: EthiopiaZone[] };

export const ETHIOPIA_ADMINISTRATIVE_HIERARCHY: EthiopiaRegion[] = [
  {
    name: "Addis Ababa",
    zones: [
      { name: "Region-level sub-cities", woredas: [
        { name: "Arada", kebeles: [{ name: "Arada 01" }, { name: "Arada 02" }] },
        { name: "Bole", kebeles: [{ name: "Bole 01" }, { name: "Bole 02" }] },
      ] },
    ],
  },
  {
    name: "Amhara",
    zones: [
      { name: "North Wollo", woredas: [
        { name: "Woldiya", kebeles: [{ name: "Woldiya 01" }, { name: "Woldiya 02" }] },
      ] },
      { name: "South Gondar", woredas: [
        { name: "Debre Tabor", kebeles: [{ name: "Debre Tabor 01" }, { name: "Debre Tabor 02" }] },
      ] },
    ],
  },
  {
    name: "Oromia",
    zones: [
      { name: "East Hararghe", woredas: [
        { name: "Harar Zuria", kebeles: [{ name: "Harar Zuria 01" }] },
      ] },
    ],
  },
  {
    name: "Sidama",
    zones: [{ name: "Sidama", woredas: [{ name: "Hawassa", kebeles: [{ name: "Hawassa 01" }] }] }],
  },
  {
    name: "Somali",
    zones: [{ name: "Jijiga", woredas: [{ name: "Jijiga", kebeles: [{ name: "Jijiga 01" }] }] }],
  },
  {
    name: "Tigray",
    zones: [{ name: "Central Tigray", woredas: [{ name: "Mekelle", kebeles: [{ name: "Mekelle 01" }] }] }],
  },
];
