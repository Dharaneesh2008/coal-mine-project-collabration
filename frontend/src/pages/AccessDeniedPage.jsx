import React from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function AccessDeniedPage({ requiredPermission = '', title = 'Permission required' }) {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="mono-card max-w-md w-full p-8 text-center space-y-4">
        <div className="h-11 w-11 mx-auto rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-[#09090B] flex items-center justify-center">
          <Lock className="h-5 w-5" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-semibold text-[#09090B]">{title}</h1>
          <p className="text-xs text-[#52525B] leading-relaxed">
            Your signed-in role (<strong className="text-[#09090B]">{user?.role || 'Operator'}</strong>) does not have permission to view this section.
          </p>
        </div>

        {requiredPermission && (
          <div className="px-3 py-2 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-[11px] font-mono text-[#52525B]">
            Missing permission: <strong className="text-[#09090B]">{requiredPermission}</strong>
          </div>
        )}

        <div className="pt-2">
          <button
            onClick={() => navigate('/')}
            className="mono-btn-primary px-4 py-2 text-xs inline-flex items-center gap-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to workspace
          </button>
        </div>
      </div>
    </div>
  );
}
