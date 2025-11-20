import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { User, Mail, Phone, Calendar, Ruler, Weight, Target, AlertTriangle, Heart } from 'lucide-react';
import EditProfile from './EditProfile';

interface UserProfile {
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

interface ProfileCardProps {
  user: UserProfile;
  onUpdate: (updatedUser: UserProfile) => void;
}

const ProfileCard: React.FC<ProfileCardProps> = ({ user, onUpdate }) => {
  // Safety check: ensure user object has required properties
  if (!user || !user.name || !user.email) {
    return (
      <Card className="w-full">
        <CardContent className="p-6">
          <div className="text-center py-8 text-gray-500">
            <User className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p className="text-lg font-medium">Invalid user data</p>
            <p className="text-sm">Please log out and register again</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Ensure arrays are properly initialized
  const safeUser = {
    ...user,
    accidentHistory: Array.isArray(user.accidentHistory) ? user.accidentHistory : [],
    allergies: Array.isArray(user.allergies) ? user.allergies : []
  };

  const getBMIColor = (bmi?: number) => {
    if (!bmi) return 'gray';
    if (bmi < 18.5) return 'blue';
    if (bmi < 25) return 'green';
    if (bmi < 30) return 'yellow';
    return 'red';
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'mild': return 'green';
      case 'moderate': return 'yellow';
      case 'severe': return 'red';
      default: return 'gray';
    }
  };

  const getRecoveryStatusColor = (status: string) => {
    switch (status) {
      case 'recovered': return 'green';
      case 'recovering': return 'yellow';
      case 'ongoing': return 'red';
      default: return 'gray';
    }
  };

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2">
          <User className="h-5 w-5" />
          Profile Information
        </CardTitle>
        <EditProfile user={safeUser} onUpdate={onUpdate} />
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Basic Information */}
        <div className="space-y-3">
          <h3 className="font-semibold text-lg">Basic Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-gray-500" />
              <span className="font-medium">Name:</span>
              <span>{safeUser.name}</span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-gray-500" />
              <span className="font-medium">Email:</span>
              <span>{safeUser.email}</span>
            </div>
            {safeUser.phone && (
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-gray-500" />
                <span className="font-medium">Phone:</span>
                <span>{safeUser.phone}</span>
              </div>
            )}
            {safeUser.age && (
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gray-500" />
                <span className="font-medium">Age:</span>
                <span>{safeUser.age} years</span>
              </div>
            )}
          </div>
        </div>

        {/* Physical Information */}
        <div className="space-y-3">
          <h3 className="font-semibold text-lg">Physical Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {safeUser.height && (
              <div className="flex items-center gap-2">
                <Ruler className="h-4 w-4 text-gray-500" />
                <span className="font-medium">Height:</span>
                <span>{safeUser.height} cm</span>
              </div>
            )}
            {safeUser.weight && (
              <div className="flex items-center gap-2">
                <Weight className="h-4 w-4 text-gray-500" />
                <span className="font-medium">Weight:</span>
                <span>{safeUser.weight} kg</span>
              </div>
            )}
            {safeUser.bmi && (
              <div className="flex items-center gap-2">
                <span className="font-medium">BMI:</span>
                <span>{typeof safeUser.bmi === 'number' && isFinite(safeUser.bmi) ? safeUser.bmi.toFixed(2) : safeUser.bmi}</span>
                <Badge variant="outline" className={`bg-${getBMIColor(safeUser.bmi)}-100 border-${getBMIColor(safeUser.bmi)}-300`}>
                  {safeUser.bmiCategory}
                </Badge>
              </div>
            )}
          </div>
          {safeUser.fitnessGoal && (
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-gray-500" />
              <span className="font-medium">Fitness Goal:</span>
              <Badge variant="outline">{safeUser.fitnessGoal.replace('_', ' ').toUpperCase()}</Badge>
            </div>
          )}
        </div>

        {/* Accident History */}
        <div className="space-y-3">
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <AlertTriangle className="h-5 w-5" />
            Accident History
          </h3>
          <div className="space-y-2">
            {safeUser.accidentHistory && safeUser.accidentHistory.length > 0 ? (
              safeUser.accidentHistory.map((accident, index) => (
                <div key={index} className="p-3 border rounded-lg">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{accident.type}</span>
                    <Badge variant="outline" className={`bg-${getRecoveryStatusColor(accident.recoveryStatus)}-100`}>
                      {accident.recoveryStatus}
                    </Badge>
                  </div>
                  <p className="text-sm text-gray-600 mt-1">{accident.description}</p>
                  {accident.date && (
                    <p className="text-xs text-gray-500 mt-1">Date: {new Date(accident.date).toLocaleDateString()}</p>
                  )}
                  {accident.restrictions && accident.restrictions.length > 0 && (
                    <div className="mt-2">
                      <span className="text-xs text-gray-500">Restrictions: </span>
                      {accident.restrictions.map((restriction, idx) => (
                        <Badge key={idx} variant="secondary" className="text-xs mr-1">
                          {restriction}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="text-center p-6 bg-gray-50 rounded-lg border-2 border-dashed border-gray-200">
                <AlertTriangle className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                <p className="text-sm text-gray-500 mb-2">No accident history recorded</p>
                <p className="text-xs text-gray-400">Click "Edit Profile" above to add injury information</p>
              </div>
            )}
          </div>
        </div>

        {/* Allergies */}
        <div className="space-y-3">
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <Heart className="h-5 w-5" />
            Allergies
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {safeUser.allergies && safeUser.allergies.length > 0 ? (
              safeUser.allergies.map((allergy, index) => (
                <div key={index} className="p-3 border rounded-lg">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{allergy.allergen}</span>
                    <div className="flex gap-1">
                      <Badge variant="outline">{allergy.type}</Badge>
                      <Badge variant="outline" className={`bg-${getSeverityColor(allergy.severity)}-100`}>
                        {allergy.severity}
                      </Badge>
                    </div>
                  </div>
                  {allergy.description && (
                    <p className="text-sm text-gray-600 mt-1">{allergy.description}</p>
                  )}
                </div>
              ))
            ) : (
              <div className="text-center p-6 bg-gray-50 rounded-lg border-2 border-dashed border-gray-200">
                <Heart className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                <p className="text-sm text-gray-500 mb-2">No allergies recorded</p>
                <p className="text-xs text-gray-400">Click "Edit Profile" above to add allergy information</p>
              </div>
            )}
          </div>
        </div>

        {/* Empty State - Only show if really minimal profile */}
        {!safeUser.height && !safeUser.weight && !safeUser.age && !safeUser.phone && !safeUser.fitnessGoal && (
          <div className="text-center py-8 text-gray-500">
            <User className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p className="text-lg font-medium">Complete your profile</p>
            <p className="text-sm">Add your physical details, health information, and preferences</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default ProfileCard;
