import React from 'react';

export function DashboardSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="lt-card p-4 space-y-2">
            <div className="lt-skeleton h-3 w-20" />
            <div className="lt-skeleton h-7 w-14" />
          </div>
        ))}
      </div>
      <div className="lt-card p-6 space-y-4">
        <div className="lt-skeleton h-4 w-32" />
        <div className="lt-skeleton h-7 w-72" />
        <div className="lt-skeleton h-2 w-full" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="lt-card overflow-hidden">
            <div className="lt-skeleton h-44 rounded-none" />
            <div className="p-4 space-y-3">
              <div className="lt-skeleton h-6 w-3/4" />
              <div className="lt-skeleton h-2 w-full" />
              <div className="lt-skeleton h-4 w-1/2" />
              <div className="lt-skeleton h-9 w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="lt-card p-4 space-y-3">
        <div className="lt-skeleton h-6 w-64" />
        <div className="lt-skeleton h-2 w-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <div className="lt-skeleton aspect-video w-full" />
          <div className="lt-skeleton h-72 w-full" />
        </div>
        <div className="lg:col-span-4">
          <div className="lt-skeleton h-[560px] w-full" />
        </div>
      </div>
    </div>
  );
}

export function NotesLibrarySkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="lt-skeleton h-10 w-64" />
      <div className="lt-card p-4 flex gap-3">
        <div className="lt-skeleton h-10 flex-1" />
        <div className="lt-skeleton h-10 w-44" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="lt-skeleton h-24 w-full" />
          ))}
        </div>
        <div className="lg:col-span-7">
          <div className="lt-skeleton h-[480px] w-full" />
        </div>
      </div>
    </div>
  );
}
