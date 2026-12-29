---
title: React Native apps
description: "Render long lists efficiently and update the layout when the window size changes."
configurations: [react-native]
---

ESLint flags calls to `map` directly inside `ScrollView` and calls to `Dimensions.get` at module load.

## Render a list

If you call `orders.map(...)` directly inside `<ScrollView>`, `javascript/eslint` reports
`gspot/restricted-syntax`. The view creates every row at once. For a growing list, use `FlatList`.
This component expects orders with a unique string `id` and a `title`.

```jsx title="OrderList.jsx"
import { FlatList, Text } from 'react-native';

export function OrderList({ orders }) {
    return (
        <FlatList
            data={orders}
            keyExtractor={(order) => order.id}
            renderItem={({ item }) => <Text>{item.title}</Text>}
        />
    );
}
```

## Read the window size

Use `useWindowDimensions` in the component. A call to `Dimensions.get` at module load keeps the old
size when the user rotates the device.

The [React Native checks](/docs/reference/configurations/react-native/#eslint-syntax-checks) also cover
credential storage and touch controls. See [React](/docs/react/) for component and hook rules.
