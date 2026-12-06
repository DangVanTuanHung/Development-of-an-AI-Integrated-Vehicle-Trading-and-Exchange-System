import { SafeAreaView, StatusBar, StyleSheet } from "react-native";
import Navigation from "./Navigation";

const App = () => (
  <SafeAreaView style={styles.container}>
    <StatusBar barStyle="dark-content" />
    <Navigation />
  </SafeAreaView>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f4f7fb"
  }
});

export default App;
