export const memberSections = ['Seznam členů', 'Pozvánky', 'Docházka', 'Registrace'];
export const managementSections = ['Analýza', 'Šablony', 'Finance', 'Export'];
export const settingsSections = ['Vzhled aplikace', 'Týmy', 'Trenéři', 'Notifikace'];

export function CoachSectionNav({label, sections, active, onSelect, disabled}: {
 label: string;
 sections: string[];
 active: string;
 onSelect: (section: string) => void;
 disabled: boolean;
}) {
 return <nav className="coach-section-nav" aria-label={label}>
  {sections.map(section => <button key={section} type="button" disabled={disabled}
   aria-current={section === active ? 'page' : undefined}
   onClick={() => onSelect(section)}>{section}</button>)}
 </nav>;
}
