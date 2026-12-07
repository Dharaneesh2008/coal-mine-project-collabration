import React from 'react';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function AccessDeniedPage({ requiredPermission = '', title = 'Access Restricted' }) {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="min-h-[65vh] flex items-center justify-center p-6">
      <div className="mono-card max-w-md w-full p-8 text-center space-y-4">
        <div className="h-14 w-14 mx-auto rounded-2xl bg-[#18181B] text-white flex items-center justify-center">
          <ShieldAlert className="h-7 w-7 text-[#F87171]" />
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-mono uppercase tracking-wider text-[#71717A]">HTTP 403 • Forbidden</div>
          <h1 className="text-xl font-semibold text-[#09090B]">{title}</h1>
          <p className="text-xs text-[#52525B] leading-relaxed">
            Your signed-in role (<strong className="text-[#09090B]">{user?.role || 'Unknown'}</strong>) does not have permission to access this module or action.
          </p>
        </div>

        {requiredPermission && (
          <div className="p-3 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-[11px] font-mono text-[#18181B]">
            Required Privilege: <strong>{requiredPermission}</strong>
          </div>
        )}

        <div className="pt-2">
          <button
            onClick={() => navigate('/')}
            className="mono-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Return to Authorized Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
