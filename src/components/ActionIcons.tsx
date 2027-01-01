import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/**
 * Drop-Cover-Hold / Lindungi Kepala icon:
 * Crouched torso with both arms arched overhead beneath a protective shield arc.
 */
export function ProtectHeadIcon({ className = 'w-6 h-6', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {/* Protective overhead arc */}
      <path d="M4.5 7.5C6.8 4.4 9.5 3.2 12 3.2C14.5 3.2 17.2 4.4 19.5 7.5" />
      {/* Head */}
      <circle cx="12" cy="10.2" r="2.2" fill="currentColor" stroke="none" />
      {/* Both arms raised protecting the head */}
      <path d="M6.8 14.2L8.4 9.2L10.6 7.8" />
      <path d="M17.2 14.2L15.6 9.2L13.4 7.8" />
      {/* Crouched torso & base */}
      <path d="M8.5 14.6C9.4 13.4 10.6 12.9 12 12.9C13.4 12.9 14.6 13.4 15.5 14.6L16.5 19.2H7.5L8.5 14.6Z" />
    </svg>
  );
}

/**
 * Merunduk / Crouch icon:
 * Distinct low-crouching figure silhouette with a downward posture cue.
 */
export function CrouchPoseIcon({ className = 'w-6 h-6', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.15}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {/* Downward posture indicator */}
      <path d="M18 4.5V9.5" />
      <path d="M15.8 7.6L18 9.8L20.2 7.6" />
      {/* Head lowered forward */}
      <circle cx="10.2" cy="8.2" r="2.2" fill="currentColor" stroke="none" />
      {/* Bent torso & arms */}
      <path d="M9.6 10.8L7.4 14.4L12.6 14.8L14.2 19.4" />
      <path d="M10.2 11.4L13.6 12.2" />
      {/* Trailing crouched knee/foot */}
      <path d="M7.4 14.4L5.8 18.6L9.4 18.6" />
    </svg>
  );
}

/**
 * Berdiri / Stand-Up icon (shown while crouching):
 * Upright standing figure silhouette with an upward posture cue.
 */
export function StandPoseIcon({ className = 'w-6 h-6', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.15}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {/* Upward posture indicator */}
      <path d="M18.2 9.5V4.5" />
      <path d="M16 6.7L18.2 4.5L20.4 6.7" />
      {/* Head */}
      <circle cx="10" cy="6.2" r="2.2" fill="currentColor" stroke="none" />
      {/* Upright torso & arms */}
      <path d="M10 8.8V14.8" />
      <path d="M6.4 12.2L10 10.2L13.6 12.2" />
      {/* Standing legs */}
      <path d="M10 14.8L7.6 19.8" />
      <path d="M10 14.8L12.4 19.8" />
    </svg>
  );
}

/**
 * Melompat / Jump icon:
 * Dynamic mid-air leaping figure with upward trajectory chevron underneath.
 */
export function JumpPoseIcon({ className = 'w-6 h-6', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.15}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {/* Head */}
      <circle cx="12.6" cy="5.4" r="2.1" fill="currentColor" stroke="none" />
      {/* Raised arms & leaping torso */}
      <path d="M7 8.4L11.2 9.2L16.2 6.8" />
      <path d="M11.6 8.8L10.4 13.4" />
      {/* Tucked mid-air legs */}
      <path d="M10.4 13.4L14.4 14.6L13.4 17.6" />
      <path d="M10.4 13.4L6.8 15.8" />
      {/* Upward jump arc cue below */}
      <path d="M6 20.2C8.4 18.6 10.3 18.2 12 18.2C13.7 18.2 15.6 18.6 18 20.2" />
    </svg>
  );
}
