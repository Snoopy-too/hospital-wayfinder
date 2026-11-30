export interface AudioFeedbackPort {
  playStep(): void;
  playTap(): void;
  playElevatorChime(): void;
  playDoorSlide(): void;
  playButtonBeep(): void;
  playRevealChime(): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
}
