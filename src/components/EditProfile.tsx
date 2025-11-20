import React, { useState, useEffect } from 'react';
import { fetchWithAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Trash2, Edit, User, Activity, AlertTriangle, Heart } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
// Removed offline sync queue: saving requires backend to be online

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

interface EditProfileProps {
  user: UserProfile;
  onUpdate: (updatedUser: UserProfile) => void;
  trigger?: React.ReactNode;
}

const EditProfile: React.FC<EditProfileProps> = ({ user, onUpdate, trigger }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState<UserProfile>(user);
  const [newAccident, setNewAccident] = useState({
    type: '',
    description: '',
    date: '',
    recoveryStatus: 'recovered',
    restrictions: [] as string[],
  });
  const [newAllergy, setNewAllergy] = useState({
    type: 'food',
    allergen: '',
    severity: 'mild',
    description: '',
  });
  const { toast } = useToast();

  useEffect(() => {
    setFormData(user);
  }, [user]);

  const handleInputChange = (field: keyof UserProfile, value: string | number | undefined) => {
    setFormData(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  const addAccident = () => {
    if (!newAccident.type || !newAccident.description) {
      toast({
        title: "Error",
        description: "Please fill in accident type and description",
        variant: "destructive",
      });
      return;
    }

    setFormData(prev => ({
      ...prev,
      accidentHistory: [
        ...(prev.accidentHistory || []),
        { ...newAccident, restrictions: newAccident.restrictions },
      ],
    }));

    setNewAccident({
      type: '',
      description: '',
      date: '',
      recoveryStatus: 'recovered',
      restrictions: [],
    });
  };

  const removeAccident = (index: number) => {
    setFormData(prev => ({
      ...prev,
      accidentHistory: prev.accidentHistory?.filter((_, i) => i !== index) || [],
    }));
  };

  const addAllergy = () => {
    if (!newAllergy.allergen) {
      toast({
        title: "Error",
        description: "Please specify the allergen",
        variant: "destructive",
      });
      return;
    }

    setFormData(prev => ({
      ...prev,
      allergies: [
        ...(prev.allergies || []),
        newAllergy,
      ],
    }));

    setNewAllergy({
      type: 'food',
      allergen: '',
      severity: 'mild',
      description: '',
    });
  };

  const removeAllergy = (index: number) => {
    setFormData(prev => ({
      ...prev,
      allergies: prev.allergies?.filter((_, i) => i !== index) || [],
    }));
  };

  const calculateBMI = (weight: number, height: number) => {
    if (!weight || !height) return 0;
    const heightInMeters = height / 100;
    return Number((weight / (heightInMeters * heightInMeters)).toFixed(1));
  };

  const getBMICategory = (bmi: number) => {
    if (bmi < 18.5) return 'Underweight';
    if (bmi < 25) return 'Normal weight';
    if (bmi < 30) return 'Overweight';
    return 'Obese';
  };

  const handleSubmit = async () => {
    setIsLoading(true);
    try {
      // Calculate BMI if height and weight are provided
      let updatedData = { ...formData };
      if (formData.height && formData.weight) {
        const bmi = calculateBMI(formData.weight, formData.height);
        updatedData = {
          ...updatedData,
          bmi,
          bmiCategory: getBMICategory(bmi),
        };
      }

      // Normalize fitnessGoal values to hyphenated format used elsewhere (e.g., weight-loss, muscle-gain)
      const goalMap: Record<string, string> = {
        weight_loss: 'weight-loss',
        muscle_gain: 'muscle-gain',
      };
      if (updatedData.fitnessGoal) {
        // if value has underscore, map; if it's one of allowed values keep as-is
        updatedData.fitnessGoal = goalMap[updatedData.fitnessGoal] || updatedData.fitnessGoal;
      }

  // Make API call to update profile
      // Prepare API payload: backend expects strings for accidentHistory and allergies
      const accidentHistoryStr = Array.isArray(updatedData.accidentHistory)
        ? updatedData.accidentHistory.map(a => `${a.type}${a.description ? `: ${a.description}` : ''}`).join('; ')
        : (typeof (updatedData as unknown as { accidentHistory?: string }).accidentHistory === 'string'
            ? (updatedData as unknown as { accidentHistory?: string }).accidentHistory
            : undefined);
      const allergiesStr = Array.isArray(updatedData.allergies)
        ? updatedData.allergies.map(a => `${a.allergen}${a.severity ? ` (${a.severity})` : ''}${a.description ? `: ${a.description}` : ''}`).join(', ')
        : (typeof (updatedData as unknown as { allergies?: string }).allergies === 'string'
            ? (updatedData as unknown as { allergies?: string }).allergies
            : undefined);

      const apiPayload = {
        ...updatedData,
        accidentHistory: accidentHistoryStr || '',
        allergies: allergiesStr || '',
      };

      const response = await fetchWithAuth('/api/user/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(apiPayload),
      });

      // If backend is unavailable or unauthorized, fall back to local-only update
      if (!response.ok) {
        throw new Error('Failed to update profile');
      }

      const result = await response.json();

      if (result.success) {
        // Normalize the user data returned from backend (same logic as Dashboard)
        const normalizedUser: UserProfile = {
          ...result.user,
          accidentHistory: Array.isArray(result.user.accidentHistory)
            ? result.user.accidentHistory
            : result.user.accidentHistory && typeof result.user.accidentHistory === 'string' && result.user.accidentHistory.trim()
            ? result.user.accidentHistory.split(';').map((accident: string) => {
                const parts = accident.trim().split(':');
                return {
                  type: parts[0]?.trim() || "General Injury",
                  description: parts[1]?.trim() || accident.trim(),
                  date: "Unknown",
                  recoveryStatus: "Recovered",
                  restrictions: []
                };
              }).filter(acc => acc.type && acc.description)
            : [],
          allergies: Array.isArray(result.user.allergies)
            ? result.user.allergies
            : typeof result.user.allergies === 'string' && result.user.allergies.trim()
            ? (result.user.allergies as unknown as string).split(',').map((allergen: string) => {
                const cleaned = allergen.trim();
                // Parse format like "Peanuts (severe): Description" or just "Peanuts"
                const match = cleaned.match(/^([^(]+)(?:\s*\(([^)]+)\))?(?:\s*:\s*(.+))?$/);
                return {
                  type: "Food",
                  allergen: match ? match[1].trim() : cleaned,
                  severity: match && match[2] ? match[2].trim() : "Moderate",
                  description: match && match[3] ? match[3].trim() : `Allergy to ${match ? match[1].trim() : cleaned}`
                };
              }).filter(allergy => allergy.allergen) // Remove empty allergens
            : []
        };

        onUpdate(normalizedUser);
        // sync userData in localStorage for frontend use
        try {
          const existing = localStorage.getItem('userData');
          const merged: UserProfile = existing ? { ...(JSON.parse(existing) as UserProfile), ...normalizedUser } : normalizedUser;
          localStorage.setItem('userData', JSON.stringify(merged));
        } catch (e) {
          console.warn('Failed to sync userData to localStorage', e);
        }
        setIsOpen(false);
        toast({
          title: "Saved to DB",
          description: "Your profile changes were saved to the database.",
        });
      } else {
        throw new Error(result.error || 'Failed to update profile');
      }
    } catch (error) {
      console.error('Update error:', error);
      toast({
        title: 'Failed to save',
        description: 'Could not save to the database. Ensure the backend is running and you are logged in.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const defaultTrigger = (
    <Button variant="default" size="sm" className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90">
      <Edit className="h-4 w-4" />
      Edit Profile
    </Button>
  );

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {trigger || defaultTrigger}
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Edit Profile
          </DialogTitle>
          <DialogDescription>
            Update your personal information, health details, and preferences.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Basic Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <User className="h-5 w-5" />
                Basic Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Full Name</Label>
                  <Input
                    id="name"
                    value={formData.name || ''}
                    onChange={(e) => handleInputChange('name', e.target.value)}
                    placeholder="Enter your full name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    value={formData.phone || ''}
                    onChange={(e) => handleInputChange('phone', e.target.value)}
                    placeholder="Enter your phone number"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="age">Age</Label>
                  <Input
                    id="age"
                    type="number"
                    value={formData.age || ''}
                    onChange={(e) => handleInputChange('age', parseInt(e.target.value) || undefined)}
                    placeholder="Enter your age"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    value={formData.email}
                    disabled
                    className="bg-gray-100"
                  />
                  <p className="text-xs text-gray-500">Email cannot be changed</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Physical Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Activity className="h-5 w-5" />
                Physical Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="height">Height (cm)</Label>
                  <Input
                    id="height"
                    type="number"
                    value={formData.height || ''}
                    onChange={(e) => handleInputChange('height', parseInt(e.target.value) || undefined)}
                    placeholder="Enter height in cm"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="weight">Weight (kg)</Label>
                  <Input
                    id="weight"
                    type="number"
                    step="0.1"
                    value={formData.weight || ''}
                    onChange={(e) => handleInputChange('weight', parseFloat(e.target.value) || undefined)}
                    placeholder="Enter weight in kg"
                  />
                </div>
                <div className="space-y-2">
                  <Label>BMI</Label>
                  <div className="p-2 bg-gray-100 rounded-md">
                    {formData.height && formData.weight ? (
                      <div>
                        <span className="font-semibold">
                          {calculateBMI(formData.weight, formData.height)}
                        </span>
                        <Badge variant="outline" className="ml-2">
                          {getBMICategory(calculateBMI(formData.weight, formData.height))}
                        </Badge>
                      </div>
                    ) : (
                      <span className="text-gray-500">Enter height & weight</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="fitnessGoal">Fitness Goal</Label>
                <Select
                  value={formData.fitnessGoal || ''}
                  onValueChange={(value) => handleInputChange('fitnessGoal', value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select your fitness goal" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="weight_loss">Weight Loss</SelectItem>
                    <SelectItem value="muscle_gain">Muscle Gain</SelectItem>
                    <SelectItem value="maintenance">Maintenance</SelectItem>
                    <SelectItem value="endurance">Endurance</SelectItem>
                    <SelectItem value="strength">Strength</SelectItem>
                    <SelectItem value="flexibility">Flexibility</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Accident History */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <AlertTriangle className="h-5 w-5" />
                Accident History
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {Array.isArray(formData.accidentHistory) && formData.accidentHistory.length > 0 && (
                <div className="space-y-2">
                  {formData.accidentHistory.map((accident, index) => (
                    <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
                      <div>
                        <div className="font-medium">{accident.type}</div>
                        <div className="text-sm text-gray-600">{accident.description}</div>
                        <div className="text-xs text-gray-500">
                          {accident.date} • Status: {accident.recoveryStatus}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeAccident(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t pt-4">
                <h4 className="font-medium mb-3">Add New Accident</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Input
                    placeholder="Accident type (e.g., knee injury)"
                    value={newAccident.type}
                    onChange={(e) => setNewAccident(prev => ({ ...prev, type: e.target.value }))}
                  />
                  <Input
                    type="date"
                    value={newAccident.date}
                    onChange={(e) => setNewAccident(prev => ({ ...prev, date: e.target.value }))}
                  />
                </div>
                <Textarea
                  placeholder="Description of the accident"
                  value={newAccident.description}
                  onChange={(e) => setNewAccident(prev => ({ ...prev, description: e.target.value }))}
                  className="mt-3"
                />
                <div className="flex gap-2 mt-3">
                  <Select
                    value={newAccident.recoveryStatus}
                    onValueChange={(value) => setNewAccident(prev => ({ ...prev, recoveryStatus: value }))}
                  >
                    <SelectTrigger className="w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="recovered">Recovered</SelectItem>
                      <SelectItem value="recovering">Recovering</SelectItem>
                      <SelectItem value="ongoing">Ongoing</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button onClick={addAccident} variant="outline" size="sm">
                    <Plus className="h-4 w-4 mr-1" />
                    Add Accident
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Allergies */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Heart className="h-5 w-5" />
                Allergies
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {Array.isArray(formData.allergies) && formData.allergies.length > 0 && (
                <div className="space-y-2">
                  {formData.allergies.map((allergy, index) => (
                    <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
                      <div>
                        <div className="font-medium">{allergy.allergen}</div>
                        <div className="text-sm text-gray-600">{allergy.description}</div>
                        <div className="flex gap-2 mt-1">
                          <Badge variant="outline">{allergy.type}</Badge>
                          <Badge variant={allergy.severity === 'severe' ? 'destructive' : 'secondary'}>
                            {allergy.severity}
                          </Badge>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeAllergy(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t pt-4">
                <h4 className="font-medium mb-3">Add New Allergy</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <Select
                    value={newAllergy.type}
                    onValueChange={(value) => setNewAllergy(prev => ({ ...prev, type: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="food">Food</SelectItem>
                      <SelectItem value="environmental">Environmental</SelectItem>
                      <SelectItem value="medication">Medication</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    placeholder="Allergen name"
                    value={newAllergy.allergen}
                    onChange={(e) => setNewAllergy(prev => ({ ...prev, allergen: e.target.value }))}
                  />
                  <Select
                    value={newAllergy.severity}
                    onValueChange={(value) => setNewAllergy(prev => ({ ...prev, severity: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mild">Mild</SelectItem>
                      <SelectItem value="moderate">Moderate</SelectItem>
                      <SelectItem value="severe">Severe</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Textarea
                  placeholder="Description or additional notes"
                  value={newAllergy.description}
                  onChange={(e) => setNewAllergy(prev => ({ ...prev, description: e.target.value }))}
                  className="mt-3"
                />
                <Button onClick={addAllergy} variant="outline" size="sm" className="mt-3">
                  <Plus className="h-4 w-4 mr-1" />
                  Add Allergy
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isLoading}>
            {isLoading ? 'Updating...' : 'Update Profile'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EditProfile;
