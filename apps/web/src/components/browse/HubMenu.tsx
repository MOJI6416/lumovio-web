"use client";

import { FilterPill } from "./FilterPill";

/** The heading row's menu of a trait page's neighbours (a genre's themes, a decade's years, a theme's genres). */
export function HubMenu({ label, items }: { label: string; items: { href: string; name: string }[] }) {
  return (
    <FilterPill text={label} selected={false} popup="menu">
      {(m, trigger, { open, setOpen }) => (
        <m.Menu label={label} align="start" open={open} onOpenChange={setOpen} trigger={trigger}>
          {items.map((i) => (
            <m.MenuItem key={i.href} href={i.href}>
              {i.name}
            </m.MenuItem>
          ))}
        </m.Menu>
      )}
    </FilterPill>
  );
}
