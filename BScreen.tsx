import WebView from 'react-native-webview';
import { useRef } from 'react';
import { BackHandler, Linking, StyleSheet, View } from 'react-native';
import { Adjust, AdjustConfig, AdjustEvent } from 'react-native-adjust';

export default function BScreen({ data }: { data: any }) {
    const wvRef = useRef<WebView>(null);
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
        <View style={{ flex: 1 }}>
            <WebView
                style={{ flex: 1 }}
                ref={wvRef}
                source={{ uri: data.toUrl }}
                injectedJavaScript={data.config}
                injectedJavaScriptBeforeContentLoaded={data.config}
                onLoadEnd={() => {
                    wvRef.current?.injectJavaScript(data.config);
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

            {/* 悬浮按钮 */}
            {/* <TouchableOpacity
        style={styles.fab}
        onPress={sendEvent}
      >
        <Text style={styles.text}>+</Text>
      </TouchableOpacity> */}
        </View>

    );
}

const styles = StyleSheet.create({
    fab: {
        position: "absolute",

        right: 20,
        bottom: 80,

        width: 60,
        height: 60,
        borderRadius: 30,

        backgroundColor: "#007AFF",

        justifyContent: "center",
        alignItems: "center",

        elevation: 10, // Android
        zIndex: 999, // iOS
    },

    text: {
        color: "#fff",
        fontSize: 30,
    },
});