import React from 'react'

// Placeholder. This layout will check the session (requireUser) and render the sidebar.
// Until that exists it must not show any council data.
export default function ProtectedCouncilLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
