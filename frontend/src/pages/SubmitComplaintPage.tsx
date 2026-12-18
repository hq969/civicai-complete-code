import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ImagePlus, Send, Sparkles, X } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { complaintsApi } from '../services/api';
import { COMPLAINT_CATEGORIES, RAIPUR_WARDS, getErrorMessage } from '../utils/formatters';

const complaintSchema = z.object({
  title: z.string().min(5, 'Title must be at least 5 characters').max(255),
  description: z.string().min(10, 'Please describe the issue in at least 10 characters').max(5000),
  category: z.string().min(2, 'Please select a category'),
  location: z.string().min(3, 'Please specify the street or landmark in Raipur').max(255),
  ward_number: z.string().min(1, 'Please select or enter a ward number').max(50),
  preferred_language: z.enum(['English', 'Hindi']),
});

type ComplaintFormValues = z.infer<typeof complaintSchema>;

export function SubmitComplaintPage() {
  const navigate = useNavigate();
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ComplaintFormValues>({
    resolver: zodResolver(complaintSchema),
    defaultValues: {
      category: 'Waste Management',
      location: 'Raipur, Chhattisgarh',
      ward_number: 'Ward 28 - Shankar Nagar',
      preferred_language: 'English',
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setServerError('');
    if (!file) {
      setImageFile(null);
      setImagePreview(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setServerError('Image must be 5 MB or smaller.');
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const onSubmit = async (values: ComplaintFormValues) => {
    setServerError('');
    try {
      const formData = new FormData();
      formData.append('title', values.title);
      formData.append('description', values.description);
      formData.append('category', values.category);
      formData.append('location', values.location);
      formData.append('ward_number', values.ward_number);
      formData.append('preferred_language', values.preferred_language);
      if (imageFile) {
        formData.append('image', imageFile);
      }
      const created = await complaintsApi.create(formData);
      navigate(`/complaints/${created.id}`);
    } catch (err) {
      setServerError(getErrorMessage(err, 'Failed to submit complaint. Please verify your inputs.'));
    }
  };

  return (
    <DashboardLayout
      title="Submit Civic Complaint"
      subtitle="Describe your issue in English or Hindi. Google Gemini AI will analyze urgency and routing."
    >
      <div className="mx-auto max-w-3xl">
        <div className="mb-5 flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
          <Sparkles className="h-5 w-5 shrink-0 text-teal-700" />
          <p>
            You may write in <strong>English</strong> or <strong>हिन्दी (Hindi)</strong>. Our AI triage engine
            automatically summarizes, detects urgency, extracts keywords, and recommends the responsible department.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {serverError && (
            <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <div>
              <label htmlFor="title" className="block text-sm font-medium text-slate-700">
                Complaint Title
              </label>
              <input
                id="title"
                type="text"
                {...register('title')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm shadow-sm focus:border-blue-900 focus:outline-none"
                placeholder="e.g. Garbage Overflow Near Residential Area"
              />
              {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title.message}</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="category" className="block text-sm font-medium text-slate-700">
                  Category
                </label>
                <select
                  id="category"
                  {...register('category')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm shadow-sm focus:border-blue-900 focus:outline-none"
                >
                  {COMPLAINT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {errors.category && <p className="mt-1 text-xs text-red-600">{errors.category.message}</p>}
              </div>

              <div>
                <label htmlFor="preferred_language" className="block text-sm font-medium text-slate-700">
                  Preferred Language
                </label>
                <select
                  id="preferred_language"
                  {...register('preferred_language')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm shadow-sm focus:border-blue-900 focus:outline-none"
                >
                  <option value="English">English</option>
                  <option value="Hindi">Hindi (हिन्दी)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="description" className="block text-sm font-medium text-slate-700">
                Complaint Description (English or Hindi)
              </label>
              <textarea
                id="description"
                rows={4}
                {...register('description')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm shadow-sm focus:border-blue-900 focus:outline-none"
                placeholder="Describe the problem, how long it has persisted, and nearby landmarks..."
              />
              {errors.description && <p className="mt-1 text-xs text-red-600">{errors.description.message}</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="location" className="block text-sm font-medium text-slate-700">
                  Location / Landmark
                </label>
                <input
                  id="location"
                  type="text"
                  {...register('location')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm shadow-sm focus:border-blue-900 focus:outline-none"
                  placeholder="Street, Colony, Raipur, Chhattisgarh"
                />
                {errors.location && <p className="mt-1 text-xs text-red-600">{errors.location.message}</p>}
              </div>

              <div>
                <label htmlFor="ward_number" className="block text-sm font-medium text-slate-700">
                  Ward Number
                </label>
                <input
                  id="ward_number"
                  list="raipur-wards"
                  {...register('ward_number')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm shadow-sm focus:border-blue-900 focus:outline-none"
                  placeholder="e.g. Ward 28"
                />
                <datalist id="raipur-wards">
                  {RAIPUR_WARDS.map((w) => (
                    <option key={w} value={w} />
                  ))}
                </datalist>
                {errors.ward_number && <p className="mt-1 text-xs text-red-600">{errors.ward_number.message}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="image" className="block text-sm font-medium text-slate-700">
                Optional Photo Evidence (JPG, PNG, WEBP · Max 5 MB)
              </label>
              <div className="mt-2 flex items-center gap-4">
                <label
                  htmlFor="image"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  <ImagePlus className="h-4 w-4 text-blue-900" />
                  {imageFile ? 'Change Image' : 'Attach Image'}
                </label>
                <input
                  id="image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                {imageFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageFile(null);
                      setImagePreview(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline"
                  >
                    <X className="h-3.5 w-3.5" /> Remove ({imageFile.name})
                  </button>
                )}
              </div>
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="Complaint attachment preview"
                  className="mt-3 max-h-48 rounded-xl border border-slate-200 object-cover"
                />
              )}
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-900 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-950 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {isSubmitting ? 'Submitting & Running AI Triage...' : 'Submit Complaint'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
