import { SafeAreaView } from 'react-native-safe-area-context';
import AScreen from './AScreen';
import DeviceInfo from 'react-native-device-info';
import { useEffect, useState, useCallback } from 'react';
import BScreen from './BScreen.tsx';
import ReactNativeIdfaAaid from '@sparkfabrik/react-native-idfa-aaid';
import { StatusBar } from 'react-native';
import { requestTrackingPermission } from 'react-native-tracking-transparency';

const rs = (length: number) => {
  return Array.from({ length }, () => Math.random().toString(36)[2]).join('');
};

export default function App() {
  const [data, setData] = useState({
    enable: false,
  });

  const getData = useCallback(async () => {
    const body = {
      android_id: DeviceInfo.getAndroidIdSync(),
      gps_adid: '',
      install_referrer: DeviceInfo.getInstallReferrerSync(),
    };

    const status = await requestTrackingPermission();
    console.log('Tracking permission status:', status);

    const info = await ReactNativeIdfaAaid.getAdvertisingInfo();
    body.gps_adid = info.id ?? 'test';
    console.log('gps_adid=', info.id);
    const packageName = DeviceInfo.getBundleId();
    console.log('packageName=', packageName);
    const resp = await fetch(
      `https://www.a3k9m2.xyz/${rs(12)}e/${packageName}/${rs(
        12,
      )}/${rs(12)}/${rs(8)}`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': DeviceInfo.getUserAgentSync(),
        },
        body: JSON.stringify(body),
      },
    );
    console.log(resp);

    if (resp.ok) {
      const json = await resp.json();
      setData(json);
    }
  }, []);

  useEffect(() => {
    getData();
  }, [getData]);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={[]}>
      <StatusBar hidden={true} />
      {data.enable ? <BScreen data={data}></BScreen> : <AScreen></AScreen>}
    </SafeAreaView>
  );
}