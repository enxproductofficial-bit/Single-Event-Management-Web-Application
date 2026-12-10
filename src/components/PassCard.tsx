"use client";

import { useState } from "react";
import { RotateCw, Download, Calendar, MapPin, ShieldAlert, CheckCircle2 } from "lucide-react";

export interface DigitalPassProps {
  pass: {
    id: string;
    passCode: string;
    status: string;
    entryStatus: string;
    version: number;
    qrDataUrl: string | null;
  };
  registrationCode: string;
  categoryName: string;
  event: {
    name: string;
    logoUrl?: string | null;
    eventDate: string;
    venue: string;
    instructions?: {
      reportingTime: string;
      entryTiming: string;
      studentIdRequirement: string;
      nonTransferablePolicy: string;
      oneTimeEntryPolicy: string;
      prohibitedItems: string;
      dressCode: string;
      emergencyContact: string;
      organizerContact: string;
      generalGuidelines: string;
    } | null;
  };
  student: {
    fullName: string;
    photoUrl: string;
    mobileNumber: string;
    collegeName: string;
    department: string;
    className: string;
    academicYear: string;
  };
}

export function DigitalPassCard({
  pass,
  registrationCode,
  categoryName,
  event,
  student,
}: DigitalPassProps) {
  const [side, setSide] = useState<"front" | "back">("front");
  const isActive = pass.status === "ACTIVE";

  return (
    <div className="mx-auto w-full max-w-md">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setSide((s) => (s === "front" ? "back" : "front"))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <RotateCw className="h-3.5 w-3.5 text-indigo-600" />
          Flip to {side === "front" ? "Back (Rules & Timings)" : "Front (QR Pass)"}
        </button>

        {isActive && (
          <a
            href={`/api/passes/${pass.id}/download`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Download className="h-3.5 w-3.5" />
            Download Print PDF
          </a>
        )}
      </div>

      {side === "front" ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-5 text-white">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {event.logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={event.logoUrl}
                    alt={event.name}
                    className="h-9 w-9 rounded-lg object-cover ring-1 ring-white/20"
                  />
                )}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-sky-400">
                    Official Digital Entry Pass
                  </p>
                  <h3 className="text-base font-bold leading-snug">{event.name}</h3>
                </div>
              </div>
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">
                {categoryName}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-sky-400" />
                {new Date(event.eventDate).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-sky-400" />
                {event.venue}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-slate-100 bg-indigo-50/70 px-5 py-2 text-xs font-semibold text-indigo-950">
            <span>PASS: {pass.passCode}</span>
            <span>REG: {registrationCode}</span>
          </div>

          <div className="p-5">
            <div className="flex gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={student.photoUrl}
                alt={student.fullName}
                className="h-24 w-20 shrink-0 rounded-xl border border-slate-200 object-cover bg-slate-100"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <h4 className="truncate text-base font-bold text-slate-900">{student.fullName}</h4>
                <p className="text-xs font-medium text-slate-600">{student.mobileNumber}</p>
                <p className="truncate text-xs text-slate-600">{student.collegeName}</p>
                <p className="truncate text-xs text-slate-500">
                  {student.department} • {student.className} ({student.academicYear})
                </p>
                <div className="pt-1 flex flex-wrap gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      isActive ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {isActive ? <CheckCircle2 className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                    {pass.status}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {pass.entryStatus === "CHECKED_IN" ? "Checked In" : "Not Checked In"}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col items-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4">
              {isActive && pass.qrDataUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pass.qrDataUrl}
                    alt={`QR for ${pass.passCode}`}
                    className="h-44 w-44 rounded-lg bg-white p-2 shadow-sm"
                  />
                  <p className="mt-2 text-xs font-bold tracking-wide text-slate-800">
                    PRESENT AT ENTRY GATE
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Single-use QR token • Carry original College Photo ID
                  </p>
                </>
              ) : (
                <div className="py-8 text-center text-sm font-medium text-rose-600">
                  QR Code disabled ({pass.status})
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
          <div className="bg-slate-900 px-5 py-4 text-white">
            <p className="text-[10px] font-bold uppercase tracking-widest text-sky-400">
              Back Side — Entry Rules & Guidelines
            </p>
            <h3 className="text-sm font-bold">{event.name}</h3>
          </div>
          <div className="divide-y divide-slate-100 p-4 text-xs">
            {[
              ["Reporting Time", event.instructions?.reportingTime || "As scheduled"],
              ["Entry Timing", event.instructions?.entryTiming || "As scheduled"],
              ["ID Requirement", event.instructions?.studentIdRequirement || "Original College ID required"],
              ["Non-Transferable", event.instructions?.nonTransferablePolicy || "Strictly non-transferable"],
              ["One-Time Entry", event.instructions?.oneTimeEntryPolicy || "Valid for single entry only"],
              ["Dress Code", event.instructions?.dressCode || "Smart Formal / Ethnic"],
              ["Prohibited Items", event.instructions?.prohibitedItems || "Alcohol & sharp items banned"],
              ["Guidelines", event.instructions?.generalGuidelines || "Follow gate staff instructions"],
              ["Emergency Contact", event.instructions?.emergencyContact || "-"],
              ["Organizer Contact", event.instructions?.organizerContact || "-"],
            ].map(([label, val]) => (
              <div key={label} className="py-2">
                <p className="font-bold text-slate-800">{label}</p>
                <p className="mt-0.5 text-slate-600">{val}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
