/**
 * Signs out and goes to the sign-in page. Used on the profile and settings
 * pages.
 */
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';

export const SignOutButton: React.FC = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();
  return (
    <Button
      variant="outline"
      size="sm"
      className="border-rose-200 text-rose-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
      leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
      onClick={async () => {
        await logout();
        navigate('/login');
      }}
    >
      Sign Out
    </Button>
  );
};
