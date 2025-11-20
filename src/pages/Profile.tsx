import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import ProfileCard from '@/components/ProfileCard';

interface UserData {
  id: string;
  name: string;
  email: string;
  phone?: string;
  age?: number;
  height?: number;
  weight?: number;
  bmi?: number;
  bmiCategory?: string;
  fitnessGoal?: string;
  accidentHistory?: Array<{
    type: string;
    description: string;
    date: string;
    recoveryStatus: string;
    restrictions: string[];
  }>;
  allergies?: Array<{
    type: string;
    allergen: string;
    severity: string;
    description: string;
  }>;
}

const Profile = () => {
  const [userData, setUserData] = useState<UserData | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const isAuth = localStorage.getItem("isAuthenticated");
    if (!isAuth) {
      navigate("/login");
      return;
    }

    // Load user data from localStorage or set default
    const storedUserData = localStorage.getItem("userData");
    if (storedUserData) {
      setUserData(JSON.parse(storedUserData));
    } else {
      // Default user data structure
      const defaultUser: UserData = {
        id: "1",
        name: "John Doe",
        email: "john.doe@example.com",
        phone: "",
        age: undefined,
        height: undefined,
        weight: undefined,
        bmi: undefined,
        bmiCategory: undefined,
        fitnessGoal: undefined,
        accidentHistory: [],
        allergies: []
      };
      setUserData(defaultUser);
      localStorage.setItem("userData", JSON.stringify(defaultUser));
    }
  }, [navigate]);

  const handleUserUpdate = (updatedUser: UserData) => {
    setUserData(updatedUser);
    localStorage.setItem("userData", JSON.stringify(updatedUser));
  };

  const handleBackToDashboard = () => {
    navigate("/dashboard");
  };

  if (!userData) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p>Loading profile...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-secondary/10 to-accent/5">
      {/* Header */}
      <header className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-40">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-4">
            <Button variant="outline" size="sm" onClick={handleBackToDashboard}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Button>
            <div>
              <h1 className="text-xl font-bold">Profile Settings</h1>
              <p className="text-sm text-muted-foreground">Manage your personal information and preferences</p>
            </div>
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="container mx-auto px-4 py-6">
        <div className="max-w-4xl mx-auto">
          <ProfileCard user={userData} onUpdate={handleUserUpdate} />
        </div>
      </div>
    </div>
  );
};

export default Profile;
