import { Button } from './ui/button';
import { User, LogOut, Save, FileText, Settings, BookOpen } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { User as UserType } from '../services/api';

interface EditorHeaderProps {
  user: UserType;
  onLogout: () => void;
  onSave: () => void;
  isSaving: boolean;
}

export function EditorHeader({ user, onLogout, onSave, isSaving }: EditorHeaderProps) {
  return (
    <header className="border-b border-pink-100 bg-white/90 backdrop-blur-md px-6 py-4 flex items-center justify-between shadow-sm">
      <div className="flex items-center gap-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-primary to-purple-300 rounded-xl flex items-center justify-center shadow-sm">
            <FileText className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-serif text-foreground tracking-wide">unbias.</h1>
            <p className="text-xs text-muted-foreground">Employee Evaluation Editor</p>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-1">
          <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:text-foreground hover:bg-primary/5">
            <BookOpen className="h-4 w-4" />
            Documents
          </Button>
          <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:text-foreground hover:bg-primary/5">
            <Settings className="h-4 w-4" />
            Settings
          </Button>
        </nav>
      </div>
      
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={onSave}
          disabled={isSaving}
          className="gap-2 border-primary/30 hover:bg-primary hover:text-white hover:border-primary transition-colors shadow-sm"
        >
          <Save className="h-4 w-4" />
          <span className="hidden sm:inline">{isSaving ? 'Saving...' : 'Save'}</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="gap-2 hover:bg-primary/5 border border-transparent hover:border-pink-100">
              <div className="w-8 h-8 bg-gradient-to-br from-primary/20 to-purple-200/30 rounded-full flex items-center justify-center">
                <User className="h-4 w-4 text-primary" />
              </div>
              <span className="hidden sm:inline font-medium">{user.name}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 border-pink-100">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                <p className="text-sm font-medium leading-none">{user.name}</p>
                <p className="text-xs text-muted-foreground">{user.email}</p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-pink-100" />
            <DropdownMenuItem className="cursor-pointer">
              <Settings className="mr-2 h-4 w-4" />
              <span>Account Settings</span>
            </DropdownMenuItem>
            <DropdownMenuItem className="cursor-pointer">
              <BookOpen className="mr-2 h-4 w-4" />
              <span>My Documents</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-pink-100" />
            <DropdownMenuItem onClick={onLogout} className="text-destructive cursor-pointer focus:text-destructive">
              <LogOut className="mr-2 h-4 w-4" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}