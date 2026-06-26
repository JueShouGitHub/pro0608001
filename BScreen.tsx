import WebView from 'react-native-webview';
import { useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, Linking, StyleSheet, View } from 'react-native';
import { Adjust, AdjustConfig, AdjustEvent } from 'react-native-adjust';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function BScreen({ data }: { data: any }) {
    const wvRef = useRef<WebView>(null);
    const [loading, setLoading] = useState<boolean>(true);

    BackHandler.addEventListener('hardwareBackPress', () => {
        if (wvRef.current) {
            wvRef.current.goBack();
            return true;
        }
        return false;
    });

    //     const sendEvent = () => {
    //         wvRef.current?.injectJavaScript(`
    //     window.jsBridge.postMessage(
    //       "test",
    //       JSON.stringify({
    //         msg: "hello from rn"
    //       })
    //     );
    //     true;
    //   `);
    //     };

    const config = new AdjustConfig(data.sdkKey, AdjustConfig.EnvironmentProduction);
    config.setLogLevel(AdjustConfig.LogLevelVerbose);
    Adjust.initSdk(config);

    return (
        // eslint-disable-next-line react/self-closing-comp
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
            <WebView
                style={{ flex: 1 }}
                ref={wvRef}
                source={{ uri: data.toUrl }}
                injectedJavaScript={data.config}
                injectedJavaScriptBeforeContentLoaded={data.config}
                allowsBackForwardNavigationGestures={true}
                useSharedProcessPool={true}
                mediaPlaybackRequiresUserAction={false}
                allowsInlineMediaPlayback={true}
                cacheEnabled={true}
                onLoadEnd={() => {
                    wvRef.current?.injectJavaScript(data.config);
                    setLoading(false);
                }}
                javaScriptCanOpenWindowsAutomatically={true}
                setSupportMultipleWindows={true}
                onOpenWindow={async event => {
                    await Linking.openURL(event.nativeEvent.targetUrl);
                }}
                onShouldStartLoadWithRequest={request => {
                    if (request.url.includes('.apk')) {
                        Linking.openURL(request.url);
                        return false;
                    }
                    return true;
                }}
                onMessage={async event => {
                    const d = JSON.parse(event.nativeEvent.data);
                    console.log(d)
                    if (d['event'] == 'openWindow') {
                        await Linking.openURL(d['params']['url']);
                    } else {
                        var adjustEvent = new AdjustEvent(d['event']);
                        if (d['params']['revenue']) {
                            adjustEvent.setRevenue(
                                Number(d['params']['revenue']),
                                d['params']['currency'],
                            );
                        }
                        Adjust.trackEvent(adjustEvent);
                    }
                }}
            />
            {loading && (
                <View style={StyleSheet.absoluteFill}>
                    <View style={styles.overlay}>
                        <View style={styles.loadingContainer}>
                            <Image source={require('./assets/logo.png')} style={{ width: 100, height: 100 }} />
                            <ActivityIndicator size="large" color="#007AFF" />
                        </View>
                    </View>
                </View>
            )}

        </SafeAreaView>

    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 1)',
    },
    loadingContainer: {
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
        backgroundColor: 'white',
        borderRadius: 10,
    },
});