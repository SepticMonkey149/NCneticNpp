import { RgbColor, rgb } from '../core/util';

export enum CameraView {
  XY = 'XY',
  YZ = 'YZ',
  XZ = 'XZ',
  xy = 'xy',
  yz = 'yz',
  xz = 'xz',
  XYZ = 'XYZ',
  xYZ = 'xYZ',
  XyZ = 'XyZ',
  XYz = 'XYz',
  xyZ = 'xyZ',
  xYz = 'xYz',
  Xyz = 'Xyz',
  xyz = 'xyz',
}

export enum CameraRoll {
  R0 = 0,
  R90 = 90,
  R180 = 180,
  R270 = 270,
}

export class ncViewOptions {
  ViewSizeX = 800;
  ViewSizeY = 600;

  DefaultView: CameraView = CameraView.XYZ;
  DefaultRoll: CameraRoll = CameraRoll.R0;

  RefreshTime = 16.0;
  ArcSectors = 64;

  HideRapids = false;
  HideAxis = false;

  BackGroundColorBot: RgbColor = rgb(20, 20, 20);
  BackGroundColorTop: RgbColor = rgb(100, 100, 100);
  RapidColor: RgbColor = rgb(255, 255, 255);

  XAxisColor: RgbColor = rgb(255, 0, 0);
  YAxisColor: RgbColor = rgb(0, 255, 0);
  ZAxisColor: RgbColor = rgb(0, 0, 255);

  FeedColor0: RgbColor = rgb(0, 255, 255);
  FeedColor1: RgbColor = rgb(255, 255, 0);
  FeedColor2: RgbColor = rgb(255, 0, 255);
  FeedColor3: RgbColor = rgb(255, 128, 0);
  FeedColor4: RgbColor = rgb(128, 255, 0);
  FeedColor5: RgbColor = rgb(0, 128, 255);
  FeedColor6: RgbColor = rgb(0, 255, 128);
  FeedColor7: RgbColor = rgb(0, 255, 0);
  FeedColor8: RgbColor = rgb(255, 0, 0);
  FeedColor9: RgbColor = rgb(0, 0, 255);

  clone(): ncViewOptions {
    const copy = new ncViewOptions();
    Object.assign(copy, this);
    copy.BackGroundColorBot = { ...this.BackGroundColorBot };
    copy.BackGroundColorTop = { ...this.BackGroundColorTop };
    copy.RapidColor = { ...this.RapidColor };
    copy.XAxisColor = { ...this.XAxisColor };
    copy.YAxisColor = { ...this.YAxisColor };
    copy.ZAxisColor = { ...this.ZAxisColor };
    copy.FeedColor0 = { ...this.FeedColor0 };
    copy.FeedColor1 = { ...this.FeedColor1 };
    copy.FeedColor2 = { ...this.FeedColor2 };
    copy.FeedColor3 = { ...this.FeedColor3 };
    copy.FeedColor4 = { ...this.FeedColor4 };
    copy.FeedColor5 = { ...this.FeedColor5 };
    copy.FeedColor6 = { ...this.FeedColor6 };
    copy.FeedColor7 = { ...this.FeedColor7 };
    copy.FeedColor8 = { ...this.FeedColor8 };
    copy.FeedColor9 = { ...this.FeedColor9 };
    return copy;
  }
}
