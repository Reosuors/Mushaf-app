import {Capacitor} from '@capacitor/core';
import {LocalNotifications,type LocalNotificationSchema} from '@capacitor/local-notifications';

// The selected in-app Adhan is the only audio for this visual companion alert.
// A separate Android Low channel avoids stacking the default chime over it.
const ADHAN_VISUAL_CHANNEL='mushaf_prayer_visual_v1';
let channelReady:Promise<void>|undefined;
export async function showPrayerVisual(notification:LocalNotificationSchema){
  if(Capacitor.getPlatform()==='android'){
    channelReady ||= LocalNotifications.createChannel({id:ADHAN_VISUAL_CHANNEL,name:'Prayer time reminders',description:'Visual prayer reminders. Any chosen Adhan audio plays separately in Mushaf.',importance:2,vibration:false}).catch(()=>{channelReady=undefined;});
    await channelReady;
    return LocalNotifications.schedule({notifications:[{...notification,channelId:ADHAN_VISUAL_CHANNEL,sound:''}]});
  }
  return LocalNotifications.schedule({notifications:[notification]});
}
