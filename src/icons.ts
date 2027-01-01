import type { H } from './ui/view';
import type { View } from 'effect/ui';
type IconProps = {
  size?: number | string;
  weight?: 'fill' | 'bold' | 'regular';
  className?: string;
};
export type IconComponent = <M>(h: H<M>, props: IconProps) => View.Content<M>;
function icon(paths: { regular: string; bold?: string; fill?: string }): IconComponent {
  const shapes = Object.fromEntries(
    Object.entries(paths).map(([weight, svg]) => [
      weight,
      Array.from(svg.matchAll(/<path d="([^"]+)"/g), (m) => m[1]),
    ]),
  );
  return (h, { size = 20, weight = 'regular', className }) =>
    h.svg
      .attr('width', String(size))
      .attr('height', String(size))
      .attr('viewBox', '0 0 256 256')
      .attr('fill', 'currentColor')
      .attr('aria-hidden', 'true')
      .class(className ?? '')
      .children((shapes[weight] ?? shapes.regular).map((d) => h.path.attr('d', d)));
}
import ArrowLeftregular from '@phosphor-icons/core/assets/regular/arrow-left.svg?raw';
export const BackIcon = icon({ regular: ArrowLeftregular });
import ArrowRightregular from '@phosphor-icons/core/assets/regular/arrow-right.svg?raw';
export const ForwardIcon = icon({ regular: ArrowRightregular });
import Bellregular from '@phosphor-icons/core/assets/regular/bell.svg?raw';
export const AlertIcon = icon({ regular: Bellregular });
import BellRingingregular from '@phosphor-icons/core/assets/regular/bell-ringing.svg?raw';
export const AlertActiveIcon = icon({ regular: BellRingingregular });
import BellSlashregular from '@phosphor-icons/core/assets/regular/bell-slash.svg?raw';
export const AlertMutedIcon = icon({ regular: BellSlashregular });
import CaretDownregular from '@phosphor-icons/core/assets/regular/caret-down.svg?raw';
import CaretDownbold from '@phosphor-icons/core/assets/bold/caret-down-bold.svg?raw';
export const ExpandIcon = icon({ regular: CaretDownregular, bold: CaretDownbold });
import CaretRightregular from '@phosphor-icons/core/assets/regular/caret-right.svg?raw';
export const DisclosureIcon = icon({ regular: CaretRightregular });
import Checkregular from '@phosphor-icons/core/assets/regular/check.svg?raw';
import Checkbold from '@phosphor-icons/core/assets/bold/check-bold.svg?raw';
export const CheckIcon = icon({ regular: Checkregular, bold: Checkbold });
import Copyregular from '@phosphor-icons/core/assets/regular/copy.svg?raw';
export const CopyIcon = icon({ regular: Copyregular });
import DeviceMobileregular from '@phosphor-icons/core/assets/regular/device-mobile.svg?raw';
export const DeviceIcon = icon({ regular: DeviceMobileregular });
import GearSixregular from '@phosphor-icons/core/assets/regular/gear-six.svg?raw';
export const SettingsIcon = icon({ regular: GearSixregular });
import Houseregular from '@phosphor-icons/core/assets/regular/house.svg?raw';
export const RoomIcon = icon({ regular: Houseregular });
import ShieldCheckregular from '@phosphor-icons/core/assets/regular/shield-check.svg?raw';
export const PrivacyIcon = icon({ regular: ShieldCheckregular });
import Headphonesregular from '@phosphor-icons/core/assets/regular/headphones.svg?raw';
export const ParentIcon = icon({ regular: Headphonesregular });
import LinkSimpleregular from '@phosphor-icons/core/assets/regular/link-simple.svg?raw';
export const InviteLinkIcon = icon({ regular: LinkSimpleregular });
import Microphoneregular from '@phosphor-icons/core/assets/regular/microphone.svg?raw';
import Microphonefill from '@phosphor-icons/core/assets/fill/microphone-fill.svg?raw';
export const MicrophoneIcon = icon({ regular: Microphoneregular, fill: Microphonefill });
import MoonStarsregular from '@phosphor-icons/core/assets/regular/moon-stars.svg?raw';
export const BabyIcon = icon({ regular: MoonStarsregular });
import Pauseregular from '@phosphor-icons/core/assets/regular/pause.svg?raw';
import Pausefill from '@phosphor-icons/core/assets/fill/pause-fill.svg?raw';
export const PauseIcon = icon({ regular: Pauseregular, fill: Pausefill });
import Plusregular from '@phosphor-icons/core/assets/regular/plus.svg?raw';
import Plusbold from '@phosphor-icons/core/assets/bold/plus-bold.svg?raw';
export const AddIcon = icon({ regular: Plusregular, bold: Plusbold });
import PlusSquareregular from '@phosphor-icons/core/assets/regular/plus-square.svg?raw';
export const AddToHomeIcon = icon({ regular: PlusSquareregular });
import Exportregular from '@phosphor-icons/core/assets/regular/export.svg?raw';
export const ShareIcon = icon({ regular: Exportregular });
import DotsThreeOutlineVerticalregular from '@phosphor-icons/core/assets/regular/dots-three-outline-vertical.svg?raw';
export const BrowserMenuIcon = icon({ regular: DotsThreeOutlineVerticalregular });
import Sunregular from '@phosphor-icons/core/assets/regular/sun.svg?raw';
export const BrightIcon = icon({ regular: Sunregular });
import Moonregular from '@phosphor-icons/core/assets/regular/moon.svg?raw';
export const NightIcon = icon({ regular: Moonregular });
import Waveformregular from '@phosphor-icons/core/assets/regular/waveform.svg?raw';
export const SoundIcon = icon({ regular: Waveformregular });
import WifiHighregular from '@phosphor-icons/core/assets/regular/wifi-high.svg?raw';
export const ConnectionIcon = icon({ regular: WifiHighregular });
import Translateregular from '@phosphor-icons/core/assets/regular/translate.svg?raw';
export const LanguageIcon = icon({ regular: Translateregular });
import Xregular from '@phosphor-icons/core/assets/regular/x.svg?raw';
export const CloseIcon = icon({ regular: Xregular });
